/* Build dashboard/data/data.js from the cleaned partner-school dataset.
 *
 * Usage: node dashboard/tools/build-data.mjs
 *
 * Plain JavaScript, no dependencies, no build step. The dashboard itself is a
 * static HTML/CSS/JS page, so the data has to be a JS assignment: browsers
 * block fetch() for local files, and the page must work when index.html is
 * opened by double-click.
 */

import { readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..");
const SOURCE_FILE = resolve(ROOT, "data", "all_schools_cleaned.csv");
const OUTPUT_FILE = resolve(ROOT, "dashboard", "data", "data.js");

const REQUIRED_COLUMNS = [
  "school",
  "student_id",
  "learner_type",
  "course",
  "term",
  "final_grade",
  "proctored_exam_grade",
  "grading_scheme"
];

/* Same tokeniser as the browser importer in assets/js/app.js, so a file read
   there and a file read here can never disagree. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let value = "";
  let quoted = false;
  const source = String(text).replace(/^\uFEFF/, "");

  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c === '"') {
        if (source[i + 1] === '"') { value += '"'; i++; }
        else quoted = false;
      } else value += c;
    } else if (c === '"') {
      quoted = true;
    } else if (c === "," || c === ";") {
      row.push(value); value = "";
    } else if (c === "\n") {
      row.push(value); rows.push(row); row = []; value = "";
    } else if (c !== "\r") {
      value += c;
    }
  }
  if (value.length || row.length) { row.push(value); rows.push(row); }
  if (!rows.length) return [];

  const header = rows.shift().map((h) => h.trim());
  return rows
    .filter((r) => r.some((cell) => String(cell).trim() !== ""))
    .map((r) => {
      const record = {};
      header.forEach((h, i) => { record[h] = r[i] === undefined ? "" : String(r[i]).trim(); });
      return record;
    });
}

function text(value) {
  return value === null || value === undefined ? "" : String(value).trim();
}

function toNumber(value) {
  const s = text(value);
  if (!s || /^(na|n\/a|nan|null|none|-)$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/* The cleaned file stores grades as proportions (0.50 = 50%). The dashboard
   works in marks (0-100) so the pass mark, grade bands and axes share one
   scale. Three decimals on that scale keep the pass/fail decision exact. */
function toMarks(value) {
  const n = toNumber(value);
  return n === null ? null : Math.round(n * 100 * 1000) / 1000;
}

/* Terms are labelled "24T1", "25Q4" (or "2024-Q1"). Return year*10+quarter so
   every chart can sort them chronologically. */
function parseTermOrder(term) {
  const s = text(term);
  let m = s.match(/^((?:19|20)\d{2})\s*[-/ ]?\s*[tq]?\s*([1-4])$/i);
  if (m) return parseInt(m[1], 10) * 10 + parseInt(m[2], 10);
  m = s.match(/^(\d{2})\s*[-/ ]?\s*[tq]\s*([1-4])$/i);
  if (m) return (2000 + parseInt(m[1], 10)) * 10 + parseInt(m[2], 10);
  throw new Error(
    `Cannot derive a sort order from term "${term}" - expected a label such as "24T1" or "2024-Q1".`
  );
}

function gradingScheme(value) {
  return /special/i.test(text(value)) ? "special" : "standard";
}

function percent(value) {
  return value === null ? "-" : (value * 100).toFixed(1) + "%";
}


function main() {
  const stat = statSync(SOURCE_FILE);
  const records = parseCsv(readFileSync(SOURCE_FILE, "utf8"));
  if (!records.length) throw new Error(`No rows found in ${SOURCE_FILE}`);

  const present = new Set(Object.keys(records[0]));
  const missing = REQUIRED_COLUMNS.filter((c) => !present.has(c));
  if (missing.length) {
    throw new Error(`${SOURCE_FILE} is missing columns: ${missing.join(", ")}`);
  }

  const rows = [];
  const keyCounts = new Map();

  for (const record of records) {
    const school = text(record.school);
    const studentId = text(record.student_id);
    const course = text(record.course);
    const term = text(record.term);

    if (!school && !course) throw new Error("Found a row without both school and course.");

    const key = [school, studentId, course, term].join("|").toLowerCase();
    keyCounts.set(key, (keyCounts.get(key) || 0) + 1);

    rows.push({
      school,
      student_id: studentId,
      /* School C does not report a learner type. Keep it blank so the dashboard
         can label it "Not reported" instead of inventing a category. */
      learner_type: text(record.learner_type),
      course,
      term,
      term_order: parseTermOrder(term),
      final_grade: toMarks(record.final_grade),
      proctored_exam_grade: toMarks(record.proctored_exam_grade),
      grading_scheme: gradingScheme(record.grading_scheme)
    });
  }

  const duplicateGroups = [...keyCounts.values()].filter((n) => n > 1).length;

  const meta = {
    updated: new Date(stat.mtime).toISOString().slice(0, 10),
    source: "all_schools_cleaned.csv - partner schools A, B and C",
    rows: rows.length
  };

  const body = rows.map((row) => "    " + JSON.stringify(row) + ",");
  const js = [
    "/* Generated by dashboard/tools/build-data.mjs from data/all_schools_cleaned.csv.",
    " * Do not edit by hand - re-run `node dashboard/tools/build-data.mjs` instead.",
    " * Grades are marks out of 100; term_order is year*10 + term number. */",
    "window.DASHBOARD_DATA = {",
    "  meta: " + JSON.stringify(meta) + ",",
    "  rows: [",
    ...body,
    "  ]",
    "};",
    ""
  ].join("\n");

  writeFileSync(OUTPUT_FILE, js, "utf8");

  const schools = [...new Set(rows.map((r) => r.school))];
  const terms = [...new Set(rows.map((r) => r.term))].sort(
    (a, b) => parseTermOrder(a) - parseTermOrder(b)
  );
  const passed = rows.filter((r) => r.final_grade !== null && r.final_grade >= 50).length;
  const tested = rows.filter((r) => r.proctored_exam_grade !== null).length;

  console.log("Wrote " + OUTPUT_FILE);
  console.log("  rows:           " + rows.length);
  console.log("  schools:        " + schools.length + " (" + schools.join(", ") + ")");
  console.log("  terms:          " + terms.length + " (" + terms[0] + " -> " + terms[terms.length - 1] + ")");
  console.log("  pass rate:      " + passed + "/" + rows.length + " = " + percent(passed / rows.length));
  console.log("  exam present:   " + tested + "/" + rows.length + " = " + percent(tested / rows.length));
  console.log(
    "  duplicate keys: " + duplicateGroups +
    (duplicateGroups ? " (the dashboard reports and removes them)" : "")
  );
}

main();
