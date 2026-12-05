"""Clean the School A J-PAL performance dataset with pandas."""

from pathlib import Path

import pandas as pd


# This script is stored in JPAL-project-2026. The original source CSV is in
# the parent folder and is never changed by this script.
PROJECT_FOLDER = Path(__file__).resolve().parent
SOURCE_FILE = (
    PROJECT_FOLDER.parent
    / "PA (Operations) - Performance Data - SchoolA.csv"
)
OUTPUT_FOLDER = PROJECT_FOLDER / "data"
OUTPUT_FILE = OUTPUT_FOLDER / "school_a_cleaned.csv"


def main():
    # Load the original data.
    school_a = pd.read_csv(SOURCE_FILE)

    # Use consistent, Python-friendly column names.
    school_a = school_a.rename(
        columns={
            "Student id": "student_id",
            "Learner Type": "learner_type",
            "Course": "course",
            "Finalgrade": "final_grade",
            "ProctoredExamgrade": "proctored_exam_grade",
            "Term": "term",
        }
    )

    # Clean spaces in text fields. We preserve the raw exam value long enough
    # to identify the meaningful text value "Not Attempted".
    for column in ["learner_type", "course", "term"]:
        school_a[column] = school_a[column].astype("string").str.strip()

    exam_text = school_a["proctored_exam_grade"].astype("string").str.strip()
    school_a["exam_status"] = "Numeric grade"
    school_a.loc[exam_text.str.casefold().eq("not attempted"), "exam_status"] = (
        "Not attempted"
    )
    school_a.loc[exam_text.isna() | exam_text.eq(""), "exam_status"] = "Missing"

    # Grades are proportions: 0.50 means 50%. Non-numeric text such as
    # "Not Attempted" is intentionally converted to a missing numeric value.
    school_a["final_grade"] = pd.to_numeric(
        school_a["final_grade"], errors="coerce"
    )
    school_a["proctored_exam_grade"] = pd.to_numeric(
        exam_text, errors="coerce"
    )

    # Add fields needed when comparing Schools A, B, and C later.
    school_a["school"] = "School A"
    school_a["passed"] = school_a["final_grade"] >= 0.50
    school_a["final_grade_pct"] = school_a["final_grade"] * 100
    school_a["proctored_exam_grade_pct"] = (
        school_a["proctored_exam_grade"] * 100
    )

    # Quality checks: identify problems rather than silently deleting rows.
    grade_columns = ["final_grade", "proctored_exam_grade"]
    out_of_range = {
        column: int(
            ((school_a[column] < 0) | (school_a[column] > 1)).fillna(False).sum()
        )
        for column in grade_columns
    }
    duplicate_count = int(
        school_a.duplicated(
            subset=["school", "student_id", "course", "term"], keep=False
        ).sum()
    )

    print("\n--- School A cleaning checks ---")
    print(f"Rows loaded: {len(school_a)}")
    print("\nMissing values:")
    print(school_a.isna().sum())
    print("\nExam status:")
    print(school_a["exam_status"].value_counts(dropna=False))
    print("\nOut-of-range grades (expected range: 0 to 1):")
    print(out_of_range)
    print(f"\nRows involved in duplicate school/student/course/term keys: {duplicate_count}")

    # Save the clean dataset without overwriting the original source file.
    OUTPUT_FOLDER.mkdir(exist_ok=True)
    school_a.to_csv(OUTPUT_FILE, index=False)
    print(f"\nSaved cleaned file to:\n{OUTPUT_FILE}")


if __name__ == "__main__":
    main()