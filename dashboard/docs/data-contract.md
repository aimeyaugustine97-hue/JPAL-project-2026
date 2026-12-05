# Data contract

The dashboard reads one long table: **one row per student, course and term**.
Any tool can produce it (Python, R, Excel, SQL). Only these columns are required -
everything else is derived at load time.

## Required columns

| Column | Type | Example | Notes |
|---|---|---|---|
| `school` | text | `School A` | partner / university. If your file has one school per sheet, add the column or name the file after the school. |
| `student_id` | text | `A-0007` | stable identifier. Rows with the same id across courses form one student. |
| `learner_type` | text | `Flipped classroom` | audience the partner targets |
| `course` | text | `14.73x` | course name or code |
| `term` | text | `2021-Q1` | any label containing a year and an optional quarter (`Q1`..`Q4`, `1`..`4`, or a season). Ordering is derived automatically. |
| `final_grade` | number or empty | `72.5` | leave empty (or `NA`) when there is no final grade |
| `proctored_exam_grade` | number or empty | `68` | leave empty when the student did not sit the exam |

## Optional columns

| Column | Type | Example | Notes |
|---|---|---|---|
| `term_order` | number | `20211` | explicit sort key, if your term labels do not sort naturally |
| `grading_scheme` | text | `special` | anything containing `special` marks the row as a special-scheme course |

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

1. **Save as `data/data.js`** - `window.DASHBOARD_DATA = { meta: {...}, rows: [...] }`
   (works from `file://`, no server, no build step), or
2. **Drag the CSV onto the page** (or use *Load CSV*) - column headers are mapped
   automatically and nothing is written to disk.

## Conventions used by the dashboard

- Pass mark: **50** on the final grade (configured in `config/dashboard.config.js`).
- Final grade is assumed to be `0.7 x proctored exam + 0.3 x online content`
  except for courses listed under `specialCourses` (e.g. `102x`).
- A row with no final grade counts as **not passed**, and is excluded from
  average-grade calculations. Both facts are stated in the *Data & methods* tab.
- Duplicates are detected on `school + student_id + course + term` and removed,
  with the count reported.
