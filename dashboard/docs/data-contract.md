# Data contract

The dashboard reads one long table: **one row per student, course and term**. Each
`course` is presented in the interface as a **course**. Any tool can produce the
table (Python, R, Excel, SQL); only the columns below are required, everything else
is derived at load time.


## Required columns

| Column | Type | Example | Notes |
|---|---|---|---|
| `school` | text | `School A` | partner / university. If your file has one school per sheet, add the column or name the file after the school. |
| `student_id` | text | `A-0007` | stable identifier. Rows with the same id across courses form one student. Ids only need to be unique **inside a school** - the same numeric id at two partners is treated as two students. |
| `learner_type` | text | `Flipped classroom` | audience the partner targets; may be empty, which is shown as "Not reported". These enrollments remain in totals and charts; the dashboard does not infer a category. |
| `course` | text | `14.73x The Challenges of Global Poverty` | full course name, optionally including its code. The complete value is displayed throughout the dashboard. |
| `term` | text | `2021-Q1` | any label carrying a year and a term number: `2021-Q1`, `24T1`, `25Q4`, or a season. Ordering is derived automatically. |
| `final_grade` | number or empty | `72.5` | leave empty (or `NA`) when there is no final grade |
| `proctored_exam_grade` | number or empty | `68` | leave empty when the student did not sit the exam |

Grades may be **marks out of 100 or proportions out of 1**. The scale is detected
once per file: if every supplied grade is between 0 and 1, the file is read as
proportions and rescaled to marks, and the rescale is reported in the
*Data & methods* tab. Keep one scale per file.

## Optional columns

| Column | Type | Example | Notes |
|---|---|---|---|
| `term_order` | number | `20241` | explicit sort key `(2000 + YY) * 10 + term number`, e.g. `24T1` -> `20241`. Supplied by the build script; only needed if your labels do not sort naturally |
| `grading_scheme` | text | `special` | anything containing `special` marks the row as a special-scheme course. Preferred over listing courses in the config, because a course can be special at one partner only. |

## Derived columns (computed by the dashboard, never required in the source)

`pass` (final >= 50), `grade_band`, `exam_taken`, `implied_online_score`
(`(final - 0.7 x exam) / 0.3`), `special` flag, and duplicate flags.

## Accepted CSV headers

The importer normalises headers (case, spaces, underscores are ignored) and
accepts these aliases, configured in `config/dashboard.config.js`:

| Field | Accepted headers |
|---|---|
| school | school, school name, university, partner, institution, tab |
| student_id | studentid, student, id, student identifier, learner id |
| learner_type | learnertype, learner, type, cohort, learner group |
| course | course, course name, course code, module |
| term | term, quarter, period, semester, term name |
| final_grade | finalgrade, final, final score, overall grade |
| proctored_exam_grade | proctoredexamgrade, examgrade, proctored exam, exam |
| grading_scheme | gradingscheme, grading, scheme |

Add a new alias there rather than renaming columns in the source file - the point
is that incoming files are not reshaped by hand.

## Loading the data

Either:

1. **Regenerate `data/data.js`** with `node dashboard/tools/build-data.mjs` - it
   reads the cleaned CSV, applies `term_order`, rescales proportions to marks and
   writes `window.DASHBOARD_DATA = { meta: {...}, rows: [...] }` (works from
   `file://`, no server, no build step), or
2. **Drag the CSV onto the page** (or use *Load CSV*) - column headers are mapped
   automatically and nothing is written to disk.

## Conventions used by the dashboard

- Pass mark: **50** on the final grade (configured in `config/dashboard.config.js`).
- Final grade is assumed to be `0.7 x proctored exam + 0.3 x online content`.
  Rows that contradict the weighting are **counted, not corrected**, and rows whose
  grading scheme says `special` are excluded from the exam-against-final scatter.
  `specialCourses` in the config matches the course name exactly, so it is only a
  fallback for files without a grading-scheme column.
- A row with no final grade counts as **not passed**, and is excluded from
  average-grade calculations. Both facts are stated in the *Data & methods* tab.
- Duplicates are detected on `school + student_id + course + term` and removed,
  with the count reported.
- Students are counted **per school**, so combining partners does not merge two
  people who happen to share an id.
- Any rate built on fewer than `lowConfidenceN` (default 30) enrollments is labelled
  low confidence. Rates and term-over-term changes remain reported with their
  enrollment counts, including for small cohorts.

