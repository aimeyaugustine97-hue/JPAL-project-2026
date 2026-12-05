/* Data layer: normalise raw rows, derive metrics, aggregate.
   Contains no programme-specific names - it reads the mapping from DASHBOARD_CONFIG. */
window.DERIVE = (function () {
  "use strict";

  function text(v) {
    if (v === null || v === undefined) return "";
    return String(v).trim();
  }

  function toNumber(v) {
    if (v === null || v === undefined) return null;
    if (typeof v === "number") return isFinite(v) ? v : null;
    var s = String(v).trim().replace(/\s/g, "").replace(",", ".");
    if (!s || /^(na|n\/a|nan|null|none|-|\.|null)$/i.test(s)) return null;
    var n = Number(s);
    return isFinite(n) ? n : null;
  }

  function outOfRange(n) {
    return n !== null && (n < 0 || n > 100);
  }

  function parseTermOrder(term) {
    var s = text(term);
    if (!s) return null;
    var ym = s.match(/(19|20)\d{2}/);
    if (!ym) {
      /* Two-digit years are common in exports: "24T1", "25Q4", "24 T2".
         Read them as 2024, 2025, ... so the term axis still sorts. */
      var sm = s.match(/(?:^|\D)(\d{2})\s*[tq]\s*([1-4])(?=\D|$)/i);
      if (sm) return (2000 + parseInt(sm[1], 10)) * 10 + parseInt(sm[2], 10);
    }
    var year = ym ? parseInt(ym[0], 10) : null;
    var rest = year !== null ? s.replace(String(year), " ") : s;
    var qm = rest.match(/(?:q|t|term|quarter|period)\s*([1-4])/i);
    var q = qm ? parseInt(qm[1], 10) : null;
    if (q === null) {
      var dm = rest.match(/(?:^|\D)([1-4])(?:\D|$)/);
      if (dm) q = parseInt(dm[1], 10);
    }
    var seasons = { winter: 1, spring: 2, summer: 3, autumn: 4, fall: 4 };
    if (q === null && year !== null) {
      var lower = s.toLowerCase();
      for (var k in seasons) {
        if (lower.indexOf(k) !== -1) { q = seasons[k]; break; }
      }
    }
    if (year !== null && q !== null) return year * 10 + q;
    if (year !== null) return year * 10;
    return null;
  }

  function bandOf(grade, cfg) {
    if (grade === null) return null;
    var bands = cfg.bands || [];
    for (var i = 0; i < bands.length; i++) {
      if (grade >= bands[i].min && grade < bands[i].max) return bands[i].label;
    }
    return bands.length ? bands[bands.length - 1].label : null;
  }

  function normalise(rawRows, cfg) {
    var F = (cfg && cfg.fields) || {};
    var D = (cfg && cfg.dimensions) || {};
    var w = (cfg && typeof cfg.examWeight === "number") ? cfg.examWeight : 0.7;
    var passMark = (cfg && typeof cfg.passMark === "number") ? cfg.passMark : 50;
    var specials = ((cfg && cfg.specialCourses) || []).map(function (s) { return String(s).toLowerCase(); });

    /* A file may carry marks (0-100) or proportions (0-1). Decide the scale
       once for the whole file, so every row is read the same way, and report
       it rather than silently guessing per row. */
    var maxGrade = 0, sawGrade = false;
    for (var g = 0; g < rawRows.length; g++) {
      var gr = rawRows[g] || {};
      var gf = toNumber(gr[F.finalGrade]);
      var ge = toNumber(gr[F.examGrade]);
      if (gf !== null) { sawGrade = true; if (Math.abs(gf) > maxGrade) maxGrade = Math.abs(gf); }
      if (ge !== null) { sawGrade = true; if (Math.abs(ge) > maxGrade) maxGrade = Math.abs(ge); }
    }
    var scale = (sawGrade && maxGrade > 0 && maxGrade <= 1) ? 100 : 1;

    var quality = {
      received: rawRows.length, dropped: 0, duplicates: 0,
      missingFinal: 0, missingExam: 0, outOfRange: 0, inconsistent: 0, special: 0,
      scale: scale, rescaled: 0
    };
    var seen = Object.create(null);
    var rows = [];

    for (var i = 0; i < rawRows.length; i++) {
      var raw = rawRows[i] || {};
      var school = text(raw[D.school]);
      var course = text(raw[D.course]);
      var term = text(raw[D.term]);
      var learner = text(raw[D.learner]);
      var sid = text(raw[F.studentId]);

      if (!school && !course) { quality.dropped++; continue; }

      var finalG = toNumber(raw[F.finalGrade]);
      var examG = toNumber(raw[F.examGrade]);
      var dupKey = [school, sid, course, term].join("|").toLowerCase();
      if (seen[dupKey]) { quality.duplicates++; continue; }
      seen[dupKey] = 1;

      if (scale !== 1) {
        if (finalG !== null) finalG = Math.round(finalG * scale * 1000) / 1000;
        if (examG !== null) examG = Math.round(examG * scale * 1000) / 1000;
        quality.rescaled++;
      }

      if (finalG === null) quality.missingFinal++;
      if (examG === null) quality.missingExam++;
      if (outOfRange(finalG) || outOfRange(examG)) quality.outOfRange++;

      var implied = (finalG !== null && examG !== null && w < 1)
        ? (finalG - w * examG) / (1 - w)
        : null;
      if (implied !== null && (implied < -0.5 || implied > 100.5)) quality.inconsistent++;

      var isSpecial = false;
      if (specials.indexOf(course.toLowerCase()) !== -1) isSpecial = true;
      if (/special/i.test(text(raw[F.gradingScheme]))) isSpecial = true;
      if (isSpecial) quality.special++;

      var order = toNumber(raw[F.termOrder]);
      if (order === null) order = parseTermOrder(term);

      rows.push({
        school: school || "Unspecified",
        student_id: sid || "__row" + i,
        learner_type: learner || "Not reported",
        course: course || "Unspecified",
        term: term || "Unspecified",
        term_order: order === null ? -1 : order,
        final: finalG,
        exam: examG,
        exam_taken: examG !== null,
        special: isSpecial,
        implied_online: implied === null ? null : Math.round(implied * 10) / 10,
        pass: finalG === null ? false : finalG >= passMark,
        band: bandOf(finalG, cfg)
      });
    }

    quality.rows = rows.length;
    return { rows: rows, quality: quality };
  }

  function metrics(rows) {
    var n = rows.length, students = Object.create(null);
    var graded = 0, passes = 0, tested = 0, testedPasses = 0, specials = 0, missing = 0;
    var fSum = 0, fN = 0, eSum = 0, eN = 0;

    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      /* A student id is only unique inside a school: prefix it so School A's
         "4" and School B's "4" stay two students when schools are combined. */
      students[r.school + "|" + r.student_id] = 1;
      if (r.final !== null) { graded++; fSum += r.final; }
      if (r.exam !== null) { eSum += r.exam; }
      if (r.pass) passes++;
      if (r.exam_taken) {
        tested++;
        if (r.pass) testedPasses++;
      }
      if (r.special) specials++;
      if (r.final === null) missing++;
    }
    fN = graded; eN = tested;

    return {
      n: n,
      students: Object.keys(students).length,
      graded: graded,
      missing: missing,
      passes: passes,
      tested: tested,
      testedPasses: testedPasses,
      specials: specials,
      passRate: n ? passes / n : null,
      gradedRate: n ? graded / n : null,
      takeup: n ? tested / n : null,
      passRateTested: tested ? testedPasses / tested : null,
      avgFinal: fN ? fSum / fN : null,
      avgExam: eN ? eSum / eN : null
    };
  }
  function distinct(rows, field) {
    var seen = Object.create(null), out = [];
    for (var i = 0; i < rows.length; i++) {
      var v = rows[i][field];
      if (!seen[v]) { seen[v] = 1; out.push(v); }
    }
    return out.sort(function (a, b) {
      return String(a).localeCompare(String(b), undefined, { numeric: true });
    });
  }

  function groupMetrics(rows, field) {
    var map = Object.create(null);
    for (var i = 0; i < rows.length; i++) {
      var k = rows[i][field];
      if (!map[k]) map[k] = [];
      map[k].push(rows[i]);
    }
    return Object.keys(map).map(function (k) {
      return { key: k, m: metrics(map[k]), rows: map[k] };
    });
  }

  function byTerm(rows) {
    var map = Object.create(null);
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (!map[r.term]) map[r.term] = { label: r.term, order: r.term_order, rows: [] };
      map[r.term].rows.push(r);
      if (r.term_order > map[r.term].order) map[r.term].order = r.term_order;
    }
    return Object.keys(map).map(function (k) {
      var g = map[k];
      return { label: g.label, order: g.order, m: metrics(g.rows), rows: g.rows };
    }).sort(function (a, b) {
      return a.order - b.order || String(a.label).localeCompare(String(b.label));
    });
  }

  /* Pass-rate change: latest term against the previous one, per group.
     Callers can set minTermRows when needed; the dashboard uses zero and
     shows enrollment counts plus low-confidence labels for small cohorts. */
  function termDeltas(rows, field, minTermRows) {
    var min = typeof minTermRows === "number" ? minTermRows : 0;
    return groupMetrics(rows, field).map(function (g) {
      var usable = byTerm(g.rows).filter(function (t) { return t.m.n >= min; });
      var last = usable[usable.length - 1];
      var prev = usable[usable.length - 2];
      var delta = (last && prev && last.m.passRate !== null && prev.m.passRate !== null)
        ? last.m.passRate - prev.m.passRate
        : null;
      return {
        key: g.key,
        m: g.m,
        delta: delta,
        lastTerm: last ? last.label : null,
        prevTerm: prev ? prev.label : null,
        lastPassRate: last ? last.m.passRate : null,
        prevPassRate: prev ? prev.m.passRate : null,
        lastN: last ? last.m.n : null,
        prevN: prev ? prev.m.n : null
      };
    });
  }

  /* Distinct courses each student passed - the credential pipeline. */
  function pathway(rows) {
    var byStudent = Object.create(null);
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var key = r.school + "|" + r.student_id;
      var s = byStudent[key] || (byStudent[key] = Object.create(null));
      if (r.pass) s[r.course] = 1;
    }
    var ids = Object.keys(byStudent);
    var ge1 = 0, ge2 = 0, ge3 = 0;
    for (var j = 0; j < ids.length; j++) {
      var c = Object.keys(byStudent[ids[j]]).length;
      if (c >= 1) ge1++;
      if (c >= 2) ge2++;
      if (c >= 3) ge3++;
    }
    return { total: ids.length, ge1: ge1, ge2: ge2, ge3: ge3 };
  }

  function median(values) {
    var v = values.filter(function (x) { return x !== null && x !== undefined && !isNaN(x); })
      .sort(function (a, b) { return a - b; });
    if (!v.length) return null;
    var mid = Math.floor(v.length / 2);
    return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
  }

  return {
    normalise: normalise,
    metrics: metrics,
    distinct: distinct,
    groupMetrics: groupMetrics,
    byTerm: byTerm,
    termDeltas: termDeltas,
    pathway: pathway,
    median: median,
    parseTermOrder: parseTermOrder,
    bandOf: bandOf,
    toNumber: toNumber
  };
})();
