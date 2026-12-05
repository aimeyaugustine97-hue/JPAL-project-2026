# Partnerships dashboard

A static, no-build dashboard for monitoring partner-level student performance.
Open `index.html` in a browser - no server, no npm, no build step.

## Quick start

1. Open `index.html` (double-click or drag into a browser tab).
2. Filter with the bar at the top: school, course, term, learner type.
3. Use the tabs: **Overview**, **Schools**, **Courses**, **Learners**, **Data & methods**.
4. `Load CSV` (or drag a CSV anywhere on the page) to replace the data without touching code.

The data currently loaded is a **placeholder generator** (`data/data.js`) so the
interface can be reviewed before the cleaned dataset exists.

## Files

```
dashboard/
├── index.html                  page structure and script order
├── config/dashboard.config.js  the only file describing a programme
├── data/
│   ├── data.js                 the dataset (placeholder for now)
│   └── raw/                    put incoming files here untouched
├── assets/
│   ├── css/tokens.css          colours, radii, shadows (light + dark)
│   ├── css/app.css             layout and components
│   ├── js/format.js            number formatting and palettes
│   ├── js/derive.js            cleaning, derived fields, aggregation
│   ├── js/charts.js            ECharts option builders (pure functions)
│   ├── js/app.js               state, filters, blocks, exports, CSV import
│   └── vendor/echarts.min.js   vendored chart library (works offline)
└── docs/data-contract.md       what the data must look like - share this
```

## Loading the real data

**Option A - file (recommended for the submission).** Replace `data/data.js` with:

```js
window.DASHBOARD_DATA = {
  meta: { updated: "2026-12-05", source: "ADEPT partner dataset" },
  rows: [
    { school: "School A", student_id: "A-0007", learner_type: "Flipped classroom",
      course: "14.73x", term: "2021-Q1", term_order: 20211,
      final_grade: 72.5, proctored_exam_grade: 68, grading_scheme: "standard" }
  ]
};
```

Generated files must be saved as JS rather than read with `fetch()` because
`fetch()` is blocked on `file://` for local files. Keeping the data as a JS
assignment is what makes double-click-to-open work.

**Option B - drag and drop.** Drop any CSV whose headers match the contract
(see `docs/data-contract.md`). Headers are matched case-insensitively against
the alias list in the config, so `Finalgrade`, `final_grade` and `Final Grade`
all work.

## Reuse for another programme

1. Copy the `dashboard/` folder.
2. Edit `config/dashboard.config.js`: title, labels, pass mark, exam weight,
   grade bands, special courses, CSV aliases.
3. Replace `data/data.js`.

No file in `assets/js/` contains a school, course or programme name, so the shell
does not need editing. `docs/data-contract.md` is the document to hand to whoever
produces the data.

## What it reports

- Volume: unique students, enrollments, per school / course / term / learner type.
- **Pass rate** and **proctored-exam take-up** side by side - with a 70% exam
  weight, take-up is the operational lever behind pass rate.
- Pass rate of those who actually sat the exam (academic signal, isolated from take-up).
- Grade distribution against the 50 pass mark, per school.
- Exam grade against final grade, with the weight boundaries drawn in.
- Course x school pass-rate heatmap.
- Credential pathway: students passing 1, 2 or 3+ courses.
- Term-over-term pass-rate change, per school.
- A rule-based watchlist and a data-reconciliation panel.
- CSV export on every table, plus export of the filtered row-level data.

## Design notes

- Light theme by default (prints well), dark toggle in the header. The choice is
  remembered in `localStorage`.
- Palette lives in `assets/css/tokens.css` (`--accent`, `--s1`..`--s6`) and is
  mirrored for charts in `assets/js/format.js`. Replace both to apply a brand.
- Numbers use tabular figures so columns do not jitter as values change.
- Series colours follow the Okabe-Ito palette, which stays distinguishable for the
  common forms of colour blindness; charts also label their values so colour is
  never the only channel.
- Respects `prefers-reduced-motion`; the page is keyboard navigable.
- `Ctrl/Cmd + P` gives a printable/PDF version (controls are hidden in print CSS).

## Requirements and limitations

- Any current Chrome, Edge, Firefox or Safari. Uses CSS `color-mix()` and
  `backdrop-filter`, so very old browsers will lose the frosted header only.
- `assets/vendor/echarts.min.js` is vendored (about 1 MB) so the page works with
  no internet connection. `index.html` falls back to the jsDelivr CDN if that
  file is missing.
- Special-grading courses are excluded from the exam-against-final scatter,
  because the drawn weight boundaries do not apply to them.
- The placeholder data is synthetic. Nothing in this folder should be read as an
  actual finding until `data/data.js` is replaced.
