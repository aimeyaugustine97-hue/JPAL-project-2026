# Partnerships dashboard

A static, no-build dashboard for monitoring partner-school and programme
performance. Plain HTML, CSS and JavaScript: open `index.html` in a browser -
no server, no npm, no build step.

It answers three questions at a glance: how the partnership is doing overall, how
each school compares with that aggregate, and which programmes need attention.

## Quick start

1. Open `index.html` (double-click or drag into a browser tab).
2. Filter with the bar at the top: school, programme, term, learner type. Every
   tab and chart follows the selection.
3. Use the tabs: **Overview**, **Schools**, **Programmes**, **Learners**,
   **Data & methods**.
4. `Load CSV` (or drag a CSV anywhere on the page) replaces the data without
   touching code.

The page loads the real partner dataset: 532 enrollments across Schools A, B and
C, terms 23T3 to 26Q3, nine programmes.


## Files

```
dashboard/
├── index.html                  page structure and script order
├── config/dashboard.config.js  the only file describing a programme
├── data/
│   ├── data.js                 the dataset (generated - do not edit by hand)
│   └── raw/                    put incoming files here untouched
├── tools/build-data.mjs        CSV -> data.js, plain Node, zero dependencies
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

## Refreshing the data

```bash
node dashboard/tools/build-data.mjs
```

It reads `data/all_schools_cleaned.csv`, writes `dashboard/data/data.js` and prints
rows, term range, pass rate, exam presence and duplicate keys, so the numbers can
be checked against the source. It is plain JavaScript with no dependencies: no
`npm install`, no bundler, nothing to keep up to date.

The data must be a JS assignment rather than a file the page fetches, because
browsers block `fetch()` on `file://`. That is what keeps double-click-to-open
working, and it is the only reason the build step exists.

Grades may arrive as marks (0-100) or as proportions (0-1). The dashboard detects
the scale once per file, rescales proportions to marks and reports the rescale in
*Data & methods* - so `data/all_schools_cleaned.csv` (0-1) and a marks file both
work, whether loaded through the script or dragged onto the page.

**Drag and drop.** Drop any CSV whose headers match the contract (see
`docs/data-contract.md`). Headers are matched case-insensitively against the
alias list in the config, so `Finalgrade`, `final_grade` and `Final Grade` all
work.


## Reuse for another programme

1. Copy the `dashboard/` folder.
2. Edit `config/dashboard.config.js`: title, labels, pass mark, exam weight,
   grade bands, special courses, low-confidence threshold, CSV aliases.
3. Regenerate `data/data.js` (or drag a CSV onto the page).

No file in `assets/js/` contains a school, course or programme name, so the shell
does not need editing. `docs/data-contract.md` is the document to hand to whoever
produces the data.

## What it reports

- **Aggregate:** unique students, enrollments, pass rate, exam presence, average
  final and exam grade, and the change against the previous term.
- **By school:** pass rate against the all-schools aggregate, grade distribution,
  exam grade against final grade with the weight boundaries drawn in, credential
  pathway, term movement with the enrollments behind each comparison.
- **By programme:** nine programmes aggregated across schools - volume, pass rate
  against the aggregate on a reference line, exam presence, programme x school
  heatmap, programme x learner type, and a sortable table with the change between
  the last two terms that hold at least 30 enrollments.
- **By learner type:** pass rate per audience and exam presence per school.
- **Decision support:** a rule-based watchlist (below the pass mark, a school or
  programme more than 5 points under the aggregate, a pass-rate fall of 10 points
  or more, one programme carrying a quarter of enrollments), low-confidence labels
  on rates built from fewer than 30 enrollments, and CSV export on every table.

## Data notes for this dataset

- **Exam presence is 99.2 %** (528 of 532 enrollments carry a proctored exam
  grade), so it is not the operational lever here; 4 "Not attempted" rows sit in
  School A, 24T3. Genuine zero marks are kept as zero, not treated as missing.
- **100 of the 523 standard-grading rows imply an online score outside 0-100**
  under the 70/30 rule (up to 130). The weights are kept as configured and those
  rows are counted in *Data & methods* rather than silently corrected, because
  the source does not explain the discrepancy.
- **School C has 11 enrollments** (9 of them special-grading JPAL 102x) and
  School B has 53, so both carry low-confidence labels. Programme rates built on
  fewer than 30 enrollments are flagged the same way.
- **Term labels come from each partner as supplied** - `25Q4` from School B next
  to `25T1` from School A. They are ordered by year and term number, never
  merged, since equality across partners is not documented.
- **Learner type is not reported by School C**, so those 11 rows appear as
  "Unspecified" rather than being assigned a category.
- **Student ids are only unique inside a school**; the same numeric id at two
  schools is two students (320 school-students across 532 enrollments).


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
- Special-grading rows are excluded from the exam-against-final scatter, because
  the drawn weight boundaries do not apply to them.
- The dataset ships with the repository, so the page is useful the moment it is
  opened: no server, no credentials, no network. `dashboard/data/data.js` is
  regenerated by `tools/build-data.mjs`; nothing else writes to it.
- Programme trend is deliberately conservative: the change is only reported when
  both compared terms hold at least 30 enrollments, so a small final cohort is
  not presented as a fall.

