/* PLACEHOLDER DATA - replace this file with the cleaned dataset, or drag a CSV onto the page.
 *
 * Required shape:
 * window.DASHBOARD_DATA = {
 *   meta: { updated: "YYYY-MM-DD", source: "..." },
 *   rows: [{
 *     school,             // partner / school name
 *     student_id,         // stable student identifier
 *     learner_type,       // audience the partner targets
 *     course,             // course name or code
 *     term,               // term / quarter label, e.g. "2021-Q1"
 *     term_order,         // optional sortable number, e.g. 20211
 *     final_grade,        // number or null
 *     proctored_exam_grade, // number or null
 *     grading_scheme      // "standard" (default) or "special"
 *   }]
 * };
 *
 * The rows below are generated so the interface can be reviewed before the real
 * dataset arrives. They contain deliberate quirks (blank grades, a duplicate,
 * an out-of-range grade) so the reconciliation panel can be checked.
 */
(function () {
  var seed = 20261205;
  function rnd() {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  }
  function gauss(mean, sd) {
    var u = 0, v = 0;
    while (u === 0) u = rnd();
    while (v === 0) v = rnd();
    return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function clamp(x) { return Math.max(0, Math.min(100, x)); }
  function round1(x) { return Math.round(x * 10) / 10; }

  var terms = [
    { label: "2021-Q1", order: 20211 },
    { label: "2021-Q2", order: 20212 },
    { label: "2022-Q1", order: 20221 },
    { label: "2022-Q2", order: 20222 }
  ];

  var profiles = [
    {
      school: "School A", students: 42, takeup: 0.46, examMean: 44, examSd: 16,
      onlineMean: 68, onlineSd: 15, courses: ["14.73x", "14.74x"],
      learners: [["Online", 0.82], ["Flipped classroom", 0.18]], trend: 1.5
    },
    {
      school: "School B", students: 34, takeup: 0.88, examMean: 62, examSd: 14,
      onlineMean: 71, onlineSd: 13, courses: ["14.73x", "14.74x", "14.75x"],
      learners: [["Flipped classroom", 0.7], ["Online", 0.3]], trend: 2.2
    },
    {
      school: "School C", students: 28, takeup: 0.71, examMean: 55, examSd: 16,
      onlineMean: 64, onlineSd: 16, courses: ["14.73x", "102x"],
      learners: [["Scholarship cohort", 0.55], ["Online", 0.45]], trend: -1.4
    }
  ];

  function pickLearner(list) {
    var r = rnd(), acc = 0;
    for (var i = 0; i < list.length; i++) {
      acc += list[i][1];
      if (r <= acc) return list[i][0];
    }
    return list[list.length - 1][0];
  }

  var rows = [];
  profiles.forEach(function (pro, pi) {
    var learners = {};
    for (var s = 0; s < pro.students; s++) {
      learners["S" + (pi + 1) + "-" + String(s + 1).padStart(3, "0")] = pickLearner(pro.learners);
    }
    terms.forEach(function (t, ti) {
      var drift = pro.trend * ti;
      pro.courses.forEach(function (course) {
        Object.keys(learners).forEach(function (id) {
          if (rnd() > 0.55) return;
          var isSpecial = course === "102x";
          var exam = rnd() < pro.takeup ? clamp(gauss(pro.examMean + drift, pro.examSd)) : null;
          var online = clamp(gauss(pro.onlineMean + drift, pro.onlineSd));
          var final;
          if (rnd() < 0.03) {
            final = null;
            exam = null;
          } else if (isSpecial) {
            final = exam === null ? null : clamp(exam * 0.95 + 4);
          } else {
            final = exam === null ? null : clamp(0.7 * exam + 0.3 * online);
          }
          rows.push({
            school: pro.school,
            student_id: id,
            learner_type: learners[id],
            course: course,
            term: t.label,
            term_order: t.order,
            final_grade: final === null ? null : round1(final),
            proctored_exam_grade: exam === null ? null : round1(exam),
            grading_scheme: isSpecial ? "special" : "standard"
          });
        });
      });
    });
  });

  /* Deliberate imperfections so the quality panel has something to report. */
  if (rows.length > 12) {
    rows.push(Object.assign({}, rows[3]));                        /* duplicate key */
    rows[7].final_grade = 105;                                    /* out of range */
    rows[9].final_grade = 95;                                     /* inconsistent weighting */
    rows[9].proctored_exam_grade = 10;
    rows[10].final_grade = null;                                  /* missing final grade */
  }

  window.DASHBOARD_DATA = {
    meta: {
      updated: "2026-12-05",
      source: "Placeholder generator - replace with the cleaned ADEPT dataset"
    },
    rows: rows
  };
})();
