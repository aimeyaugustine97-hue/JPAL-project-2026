"""Create a static partnerships dashboard image from analysis summary tables."""

from pathlib import Path
import textwrap

import matplotlib.pyplot as plt
from matplotlib.gridspec import GridSpec
import pandas as pd


PROJECT_FOLDER = Path(__file__).resolve().parent.parent
OUTPUT_FOLDER = PROJECT_FOLDER / "outputs"
DASHBOARD_FILE = OUTPUT_FOLDER / "partnerships_dashboard.png"

SCHOOL_COLORS = {
    "School A": "#3565A8",
    "School B": "#E07A35",
    "School C": "#4E9A72",
}
ALERT_COLORS = {
    "Green": "#4E9A72",
    "Amber": "#D99A2B",
    "Red": "#C94B4B",
    "Small cohort": "#8B8B8B",
}


def load_outputs():
    """Load dashboard inputs created by analyze_dashboard.py."""
    return {
        "kpis": pd.read_csv(OUTPUT_FOLDER / "overall_kpis.csv"),
        "schools": pd.read_csv(OUTPUT_FOLDER / "school_summary.csv"),
        "terms": pd.read_csv(OUTPUT_FOLDER / "term_summary.csv"),
        "courses": pd.read_csv(OUTPUT_FOLDER / "course_summary.csv"),
        "learner_types": pd.read_csv(OUTPUT_FOLDER / "learner_type_summary.csv"),
        "exam_status": pd.read_csv(OUTPUT_FOLDER / "school_a_exam_status_summary.csv"),
    }


def add_kpi_card(axis, title, value, subtitle):
    """Format a small KPI card."""
    axis.set_facecolor("#F4F7FB")
    axis.set_xticks([])
    axis.set_yticks([])
    for spine in axis.spines.values():
        spine.set_visible(False)
    axis.text(0.06, 0.72, title, fontsize=11, fontweight="bold", color="#344054")
    axis.text(0.06, 0.35, value, fontsize=24, fontweight="bold", color="#17365D")
    axis.text(0.06, 0.12, subtitle, fontsize=8.5, color="#667085")


def short_course_name(course):
    """Make long course names fit a compact horizontal chart."""
    return "\n".join(textwrap.wrap(course.replace("JPAL ", ""), width=34))


def main():
    tables = load_outputs()
    kpi_values = dict(zip(tables["kpis"]["metric"], tables["kpis"]["value"]))

    figure = plt.figure(figsize=(19, 16), facecolor="white")
    grid = GridSpec(
        5,
        12,
        figure=figure,
        height_ratios=[0.6, 1.15, 3.2, 3.5, 3.1],
        hspace=0.85,
        wspace=1.2,
    )

    figure.text(
        0.03,
        0.975,
        "J-PAL / ADEPT Partnerships Performance Dashboard",
        fontsize=22,
        fontweight="bold",
        color="#17365D",
        va="top",
    )
    figure.text(
        0.03,
        0.949,
        "Student-course-term performance across School A, School B, and School C",
        fontsize=10.5,
        color="#667085",
        va="top",
    )

    kpi_specs = [
        ("Total enrollments", f"{kpi_values['Total enrollments']:.0f}", "student-course-term records"),
        (
            "Unique learners",
            f"{kpi_values['Unique learners (school-level IDs)']:.0f}",
            "counted within each school",
        ),
        ("Overall pass rate", f"{kpi_values['Overall pass rate (%)']:.1f}%", "final grade of at least 50%"),
        (
            "Average final grade",
            f"{kpi_values['Average final grade (%)']:.1f}%",
            "across all enrollments",
        ),
    ]
    for position, (title, value, subtitle) in enumerate(kpi_specs):
        add_kpi_card(figure.add_subplot(grid[1, position * 3 : (position + 1) * 3]), title, value, subtitle)

    # School comparison: pass rate, with enrollment labels to provide context.
    school_axis = figure.add_subplot(grid[2, :5])
    schools = tables["schools"].sort_values("school")
    bars = school_axis.bar(
        schools["school"],
        schools["pass_rate"],
        color=[SCHOOL_COLORS[school] for school in schools["school"]],
        width=0.58,
    )
    school_axis.axhline(80, color="#98A2B3", linestyle="--", linewidth=1)
    school_axis.text(2.42, 81.5, "80% monitoring benchmark", ha="right", fontsize=8, color="#667085")
    for bar, (_, row) in zip(bars, schools.iterrows()):
        school_axis.text(
            bar.get_x() + bar.get_width() / 2,
            bar.get_height() + 2.2,
            f"{row['pass_rate']:.1f}%\n(n={row['enrollments']})",
            ha="center",
            va="bottom",
            fontsize=10,
            fontweight="bold",
        )
    school_axis.set_ylim(0, 105)
    school_axis.set_ylabel("Pass rate (%)")
    school_axis.set_title("Partner comparison: pass rate and enrollment volume", loc="left", fontweight="bold")
    school_axis.spines[["top", "right"]].set_visible(False)

    # School A exam engagement: use percentage to keep the four non-attempts visible.
    exam_axis = figure.add_subplot(grid[2, 5:8])
    exam = tables["exam_status"].copy()
    exam["share"] = exam["enrollments"] / exam["enrollments"].sum() * 100
    colors = ["#3565A8" if status == "Numeric grade" else "#C94B4B" for status in exam["exam_status"]]
    exam_bars = exam_axis.bar(exam["exam_status"], exam["share"], color=colors, width=0.55)
    for bar, (_, row) in zip(exam_bars, exam.iterrows()):
        exam_axis.text(
            bar.get_x() + bar.get_width() / 2,
            bar.get_height() + 3,
            f"{row['share']:.1f}%\n(n={row['enrollments']})",
            ha="center",
            fontsize=10,
            fontweight="bold",
        )
    exam_axis.set_ylim(0, 112)
    exam_axis.set_ylabel("Share of School A enrollments (%)")
    exam_axis.set_title("School A: proctored exam engagement", loc="left", fontweight="bold")
    exam_axis.spines[["top", "right"]].set_visible(False)

    note_axis = figure.add_subplot(grid[2, 8:])
    note_axis.axis("off")
    note_axis.set_facecolor("#F8FAFC")
    note_axis.text(0.03, 0.91, "How to read alerts", fontsize=12, fontweight="bold", color="#17365D")
    note_axis.text(
        0.03,
        0.69,
        "Red: pass rate <60%, non-attempt rate ≥5%, or very-low-grade rate ≥30%.",
        fontsize=9.5,
        color="#344054",
        wrap=True,
    )
    note_axis.text(
        0.03,
        0.47,
        "Amber: pass rate <80%, any non-attempts, or very-low-grade rate ≥20%.",
        fontsize=9.5,
        color="#344054",
        wrap=True,
    )
    note_axis.text(
        0.03,
        0.25,
        "Small cohort: fewer than 10 enrollments—review cautiously, not as a definitive alert.",
        fontsize=9.5,
        color="#344054",
        wrap=True,
    )

    # Course performance: keep only groups with ten or more enrollments.
    course_axis = figure.add_subplot(grid[3, :7])
    courses = tables["courses"].query("enrollments >= 10").copy()
    courses["label"] = courses.apply(
        lambda row: f"{row['school']} | {short_course_name(row['course'])}", axis=1
    )
    courses = courses.sort_values("pass_rate")
    course_bars = course_axis.barh(
        courses["label"],
        courses["pass_rate"],
        color=[ALERT_COLORS[status] for status in courses["alert_status"]],
    )
    course_axis.axvline(50, color="#667085", linestyle="--", linewidth=1)
    course_axis.text(51, len(courses) - 0.55, "Pass threshold", fontsize=8, color="#667085")
    for bar, (_, row) in zip(course_bars, courses.iterrows()):
        course_axis.text(
            min(row["pass_rate"] + 1.2, 96),
            bar.get_y() + bar.get_height() / 2,
            f"{row['pass_rate']:.1f}% (n={row['enrollments']})",
            va="center",
            fontsize=8.5,
        )
    course_axis.set_xlim(0, 105)
    course_axis.set_xlabel("Pass rate (%)")
    course_axis.set_title("Course performance: cohorts with at least 10 enrollments", loc="left", fontweight="bold")
    course_axis.spines[["top", "right"]].set_visible(False)

    # Learner types: School C is intentionally absent because source data omit it.
    learner_axis = figure.add_subplot(grid[3, 8:])
    learners = tables["learner_types"].sort_values(["school", "learner_type"])
    learner_colors = [SCHOOL_COLORS[school] for school in learners["school"]]
    learner_bars = learner_axis.bar(
        learners["learner_type"], learners["pass_rate"], color=learner_colors
    )
    for bar, (_, row) in zip(learner_bars, learners.iterrows()):
        learner_axis.text(
            bar.get_x() + bar.get_width() / 2,
            bar.get_height() + 2,
            f"{row['pass_rate']:.0f}%\n{row['school']}\nn={row['enrollments']}",
            ha="center",
            fontsize=7.5,
        )
    learner_axis.set_ylim(0, 117)
    learner_axis.set_ylabel("Pass rate (%)")
    learner_axis.tick_params(axis="x", labelrotation=25)
    learner_axis.set_title("Performance by learner type (Schools A and B only)", loc="left", fontweight="bold")
    learner_axis.spines[["top", "right"]].set_visible(False)

    # Trends are shown as separate lines by school because T and Q calendars differ.
    trend_axis = figure.add_subplot(grid[4, :])
    terms = tables["terms"].sort_values(["school", "term_year", "term_cycle", "term_number"])
    for school, group in terms.groupby("school", sort=False):
        trend_axis.plot(
            group["term"],
            group["enrollments"],
            marker="o",
            linewidth=2.5,
            label=school,
            color=SCHOOL_COLORS[school],
        )
        for _, row in group.iterrows():
            trend_axis.annotate(
                f"{row['enrollments']}\n{row['pass_rate']:.0f}% pass",
                (row["term"], row["enrollments"]),
                textcoords="offset points",
                xytext=(0, 8),
                ha="center",
                fontsize=7.5,
                color=SCHOOL_COLORS[school],
            )
    trend_axis.set_ylabel("Enrollments")
    trend_axis.set_xlabel("Term (term systems differ by partner)")
    trend_axis.set_title("Enrollment and pass-rate trends within each partner", loc="left", fontweight="bold")
    trend_axis.legend(frameon=False, loc="upper left")
    trend_axis.spines[["top", "right"]].set_visible(False)
    trend_axis.grid(axis="y", alpha=0.2)

    figure.text(
        0.03,
        0.012,
        "Method note: Each record is one student-course-term enrollment. Passing requires final grade ≥50%. "
        "School C does not report learner type. School C JPAL 102x uses special grading; its supplied final grade and pass result are retained.",
        fontsize=8.5,
        color="#667085",
    )
    figure.savefig(DASHBOARD_FILE, dpi=220, bbox_inches="tight")
    print(f"Saved dashboard image: {DASHBOARD_FILE}")


if __name__ == "__main__":
    main()