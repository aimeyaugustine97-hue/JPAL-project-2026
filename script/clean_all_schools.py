"""Clean and combine the three J-PAL partner-school performance datasets."""

from pathlib import Path

import pandas as pd


PROJECT_FOLDER = Path(__file__).resolve().parent.parent
SOURCE_FOLDER = PROJECT_FOLDER.parent
OUTPUT_FOLDER = PROJECT_FOLDER / "data"

SOURCES = {
    "School A": SOURCE_FOLDER / "PA (Operations) - Performance Data - SchoolA.csv",
    "School B": SOURCE_FOLDER / "PA (Operations) - Performance Data - SchoolB.csv",
    "School C": SOURCE_FOLDER / "PA (Operations) - Performance Data - SchoolC.csv",
}


def standardize_headers(data):
    """Make header variations such as FinalGrade/Finalgrade consistent."""
    data = data.copy()
    data.columns = (
        data.columns.str.strip()
        .str.lower()
        .str.replace(" ", "_", regex=False)
    )
    return data.rename(
        columns={
            "student_id": "student_id",
            "learnertype": "learner_type",
            "finalgrade": "final_grade",
            "proctoredexamgrade": "proctored_exam_grade",
        }
    )


def clean_school(source_file, school):
    """Return a cleaned DataFrame for one partner school."""
    data = standardize_headers(pd.read_csv(source_file))

    required_columns = {
        "student_id",
        "course",
        "final_grade",
        "proctored_exam_grade",
        "term",
    }
    missing_columns = required_columns - set(data.columns)
    if missing_columns:
        raise ValueError(f"{source_file.name} is missing columns: {sorted(missing_columns)}")

    # School C does not provide learner type. Leave it missing rather than
    # assigning an invented category.
    if "learner_type" not in data.columns:
        data["learner_type"] = pd.NA

    for column in ["learner_type", "course", "term"]:
        data[column] = data[column].astype("string").str.strip()

    # Record the meaning of non-numeric exam values before numeric conversion.
    exam_text = data["proctored_exam_grade"].astype("string").str.strip()
    data["exam_status"] = "Numeric grade"
    data.loc[exam_text.str.casefold().eq("not attempted"), "exam_status"] = (
        "Not attempted"
    )
    data.loc[exam_text.isna() | exam_text.eq(""), "exam_status"] = "Missing"

    # Keep grades as proportions (for example, 0.50 = 50%) for calculation.
    data["final_grade"] = pd.to_numeric(data["final_grade"], errors="coerce")
    data["proctored_exam_grade"] = pd.to_numeric(exam_text, errors="coerce")

    data["school"] = school

    # School C's JPAL 102x course has special grading. Do not recalculate its
    # supplied final grade; the reported grade remains the official result.
    special_grading = (
        data["school"].eq("School C")
        & data["course"].str.contains("102x", case=False, na=False)
    )
    data["grading_scheme"] = "Standard 70/30"
    data.loc[special_grading, "grading_scheme"] = "Special grading"

    # The assignment's pass threshold applies to every school/course, including
    # School C 102x: a final grade of 0.50 (50%) or more is a pass.
    data["passed"] = data["final_grade"] >= 0.50
    data["final_grade_pct"] = data["final_grade"] * 100
    data["proctored_exam_grade_pct"] = data["proctored_exam_grade"] * 100

    ordered_columns = [
        "school",
        "student_id",
        "learner_type",
        "course",
        "term",
        "final_grade",
        "proctored_exam_grade",
        "exam_status",
        "grading_scheme",
        "passed",
        "final_grade_pct",
        "proctored_exam_grade_pct",
    ]
    return data[ordered_columns]


def report_checks(data, name):
    """Print transparent data-quality checks without deleting any records."""
    duplicate_rows = data.duplicated(
        subset=["school", "student_id", "course", "term"], keep=False
    ).sum()
    out_of_range = {
        column: int(
            ((data[column] < 0) | (data[column] > 1)).fillna(False).sum()
        )
        for column in ["final_grade", "proctored_exam_grade"]
    }

    print(f"\n--- {name} checks ---")
    print(f"Rows: {len(data)}")
    print("Missing values:")
    print(data.isna().sum())
    print("Exam status:")
    print(data["exam_status"].value_counts(dropna=False))
    print("Grading scheme:")
    print(data["grading_scheme"].value_counts(dropna=False))
    print(f"Out-of-range grades: {out_of_range}")
    print(f"Rows involved in duplicate school/student/course/term keys: {duplicate_rows}")


def main():
    OUTPUT_FOLDER.mkdir(exist_ok=True)
    cleaned_schools = []

    for school, source_file in SOURCES.items():
        if not source_file.exists():
            raise FileNotFoundError(f"Source file not found: {source_file}")

        cleaned = clean_school(source_file, school)
        report_checks(cleaned, school)

        output_file = OUTPUT_FOLDER / f"{school.lower().replace(' ', '_')}_cleaned.csv"
        cleaned.to_csv(output_file, index=False)
        cleaned_schools.append(cleaned)
        print(f"Saved: {output_file}")

    all_schools = pd.concat(cleaned_schools, ignore_index=True)
    report_checks(all_schools, "All schools combined")

    combined_file = OUTPUT_FOLDER / "all_schools_cleaned.csv"
    all_schools.to_csv(combined_file, index=False)
    print(f"\nSaved combined dataset: {combined_file}")


if __name__ == "__main__":
    main()