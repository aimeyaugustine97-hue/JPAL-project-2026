/**
 * Dashboard configuration.
 * This is the ONLY file to edit when reusing the shell for another programme.
 * The rendering code contains no school, course or term names.
 */
window.DASHBOARD_CONFIG = {
  title: "Partnerships dashboard",
  subtitle: "Student performance across partner universities and programmes",
  org: "ADEPT",
  footer: "Built from the ADEPT partner dataset. Figures are derived from the loaded data.",

  // Business rules (documented in the Methods tab)
  passMark: 50,
  examWeight: 0.7,

  // Column mapping: contract name -> field in each data row
  dimensions: {
    school: "school",
    course: "course",
    term: "term",
    learner: "learner_type"
  },
  fields: {
    studentId: "student_id",
    finalGrade: "final_grade",
    examGrade: "proctored_exam_grade",
    gradingScheme: "grading_scheme",
    termOrder: "term_order"
  },
  labels: {
    school: "School",
    course: "Programme",
    term: "Term",
    learner: "Learner type"
  },

  // Courses listed here are always reported as "special grading". Matching is
  // exact, so when a course is only special at one partner, flag it on the row
  // instead: any grading_scheme containing "special" sets the flag.
  specialCourses: [],

  // A rate built on fewer enrollments than this is labelled low confidence,
  // so a school or programme with a handful of rows is not read as a trend.
  lowConfidenceN: 30,

  // Grade bands used by the distribution chart (upper bound exclusive)
  bands: [
    { label: "Fail (<50)", min: -Infinity, max: 50 },
    { label: "Pass 50-69", min: 50, max: 70 },
    { label: "Good 70-84", min: 70, max: 85 },
    { label: "Distinction 85+", min: 85, max: Infinity }
  ],

  tabs: [
    { id: "overview", label: "Overview" },
    { id: "schools", label: "Schools" },
    { id: "programmes", label: "Programmes" },
    { id: "learners", label: "Learners" },
    { id: "methods", label: "Data & methods" }
  ],

  // Column aliases accepted by the "Load CSV" / drag-and-drop importer.
  // Keys are normalised headers (lowercase, non-alphanumerics removed).
  csvAliases: {
    school: ["school", "schoolname", "university", "partner", "institution", "tab"],
    student_id: ["studentid", "student", "id", "studentidentifier", "learnerid"],
    learner_type: ["learnertype", "learner", "type", "cohort", "learnergroup"],
    course: ["course", "coursename", "coursecode", "module"],
    term: ["term", "quarter", "period", "semester", "termname"],
    final_grade: ["finalgrade", "final", "finalscore", "overallgrade"],
    proctored_exam_grade: ["proctoredexamgrade", "examgrade", "proctoredexam", "exam", "proctoredexamscore"],
    grading_scheme: ["gradingscheme", "grading", "scheme"],
    term_order: ["termorder", "termsequence"]
  }
};
