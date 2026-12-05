"""Create dashboard-ready summary tables from cleaned J-PAL performance data."""

from pathlib import Path

import pandas as pd


PROJECT_FOLDER = Path(__file__).resolve().parent.parent
INPUT_FILE = PROJECT_FOLDER / "data" / "all_schools_cleaned.csv"
OUTPUT_FOLDER = PROJECT_FOLDER / "outputs"

PASS_ALERT_THRESHOLD = 0.60
VERY_LOW_GRADE_THRESHOLD = 0.30
MINIMUM_ALERT_COHORT = 10
RED_NON_ATTEMPT_THRESHOLD = 5
RED_VERY_LOW_GRADE_RATE = 30


def add_term_sort_columns(data):
    """Create fields to sort each school's terms chronologically."""
    data = data.copy()
    term_parts = data["term"].str.extract(r"^(\d{2})([TQ])(\d+)$")
    data["term_year"] = pd.to_numeric(term_parts[0], errors="coerce")
    data["term_cycle"] = term_parts[1]
    data["term_number"] = pd.to_numeric(term_parts[2], errors="coerce")
    return data


def summarise(data, group_columns):
    """Calculate common volume, performance, and engagement metrics."""
    summary = (
        data.groupby(group_columns, dropna=False)
        .agg(
            enrollments=("student_id", "size"),
            unique_learners=("student_id", "nunique"),
            pass_rate=("passed", "mean"),
            average_final_grade=("final_grade", "mean"),
            average_exam_grade=("proctored_exam_grade", "mean"),
            non_attempt_rate=(
                "exam_status", lambda values: values.eq("Not attempted").mean()
            ),
            very_low_grade_rate=(
                "final_grade", lambda values: values.lt(VERY_LOW_GRADE_THRESHOLD).mean()
            ),
        )
        .reset_index()
    )

    percentage_columns = [
        "pass_rate",
        "average_final_grade",
        "average_exam_grade",
        "non_attempt_rate",
        "very_low_grade_rate",
    ]
    summary[percentage_columns] = (summary[percentage_columns] * 100).round(1)
    return summary


def add_alert_status(summary):
    """Flag sizable cohorts that warrant follow-up; do not overread small groups."""
    summary = summary.copy()
    summary["alert_status"] = "Green"

    small_cohort = summary["enrollments"] < MINIMUM_ALERT_COHORT
    red = (
        summary["pass_rate"].lt(PASS_ALERT_THRESHOLD * 100)
        | summary["non_attempt_rate"].ge(RED_NON_ATTEMPT_THRESHOLD)
        | summary["very_low_grade_rate"].ge(RED_VERY_LOW_GRADE_RATE)
    )
    amber = (
        summary["pass_rate"].lt(80)
        | summary["non_attempt_rate"].gt(0)
        | summary["very_low_grade_rate"].ge(20)
    )

    summary.loc[amber, "alert_status"] = "Amber"
    summary.loc[red, "alert_status"] = "Red"
    summary.loc[small_cohort, "alert_status"] = "Small cohort"
    return summary


def save_table(data, filename):
    """Save a table and report its destination."""
    output_file = OUTPUT_FOLDER / filename
    data.to_csv(output_file, index=False)
    print(f"Saved: {output_file}")


def main():
    OUTPUT_FOLDER.mkdir(exist_ok=True)
    data = pd.read_csv(INPUT_FILE)
    data = add_term_sort_columns(data)
    data["very_low_final_grade"] = data["final_grade"] < VERY_LOW_GRADE_THRESHOLD

    # Overall KPIs: unique learners are counted within school because student
    # IDs may overlap across partners.
    overall_kpis = pd.DataFrame(
        {
            "metric": [
                "Total enrollments",
                "Unique learners (school-level IDs)",
                "Overall pass rate (%)",
                "Average final grade (%)",
                "Proctored exam non-attempt rate (%)",
                "Very low final grade rate below 30% (%)",
            ],
            "value": [
                len(data),
                data.drop_duplicates(["school", "student_id"]).shape[0],
                round(data["passed"].mean() * 100, 1),
                round(data["final_grade"].mean() * 100, 1),
                round(data["exam_status"].eq("Not attempted").mean() * 100, 1),
                round(data["very_low_final_grade"].mean() * 100, 1),
            ],
        }
    )

    school_summary = summarise(data, ["school"])
    school_summary = add_alert_status(school_summary).sort_values("school")

    term_summary = summarise(data, ["school", "term", "term_year", "term_cycle", "term_number"])
    term_summary = add_alert_status(term_summary).sort_values(
        ["school", "term_year", "term_cycle", "term_number"]
    )

    course_summary = summarise(data, ["school", "course", "grading_scheme"])
    course_summary = add_alert_status(course_summary).sort_values(
        ["school", "pass_rate", "enrollments"], ascending=[True, True, False]
    )

    # School C does not provide learner type, so it is intentionally excluded.
    learner_type_data = data[data["learner_type"].notna()].copy()
    learner_type_summary = summarise(learner_type_data, ["school", "learner_type"])
    learner_type_summary = add_alert_status(learner_type_summary).sort_values(
        ["school", "pass_rate", "enrollments"], ascending=[True, True, False]
    )

    school_a_exam_summary = summarise(
        data[data["school"].eq("School A")], ["exam_status"]
    ).sort_values("exam_status")

    risk_table = (
        course_summary[
            [
                "school",
                "course",
                "grading_scheme",
                "enrollments",
                "pass_rate",
                "average_final_grade",
                "non_attempt_rate",
                "very_low_grade_rate",
                "alert_status",
            ]
        ]
        .sort_values(
            ["alert_status", "pass_rate", "enrollments"],
            ascending=[True, True, False],
        )
    )

    save_table(overall_kpis, "overall_kpis.csv")
    save_table(school_summary, "school_summary.csv")
    save_table(term_summary, "term_summary.csv")
    save_table(course_summary, "course_summary.csv")
    save_table(learner_type_summary, "learner_type_summary.csv")
    save_table(school_a_exam_summary, "school_a_exam_status_summary.csv")
    save_table(risk_table, "course_risk_table.csv")

    print("\n--- Overall dashboard KPIs ---")
    print(overall_kpis.to_string(index=False))
    print("\n--- School comparison ---")
    print(school_summary.to_string(index=False))
    print("\n--- Course risk table ---")
    print(risk_table.to_string(index=False))


if __name__ == "__main__":
    main()