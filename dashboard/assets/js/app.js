/* Application shell: state, filters, blocks and chart mounting.
   Everything course-specific comes from config/dashboard.config.js and data/data.js. */
(function () {
  "use strict";

  var CFG = window.DASHBOARD_CONFIG || {};
  var DF = window.DF;
  var D = window.DERIVE;
  var C = window.CHARTS;

  var state = {
    school: "all", course: "all", term: "all", learner: "all",
    tab: "overview", theme: "light", sort: {}
  };

  var DATA = { rows: [], quality: null, meta: {} };
  var charts = {};
  var jobs = { spark: [], counters: [] };

  /* ---------------- data ---------------- */

  function loadDataset(payload) {
    var raw = (payload && payload.rows) || [];
    var norm = D.normalise(raw, CFG);
    DATA.rows = norm.rows;
    DATA.quality = norm.quality;
    DATA.meta = (payload && payload.meta) || {};
    if (!DATA.meta.updated) DATA.meta.updated = DF.today();
    state.school = state.course = state.term = state.learner = "all";
  }

  function optionRows(except) {
    return DATA.rows.filter(function (r) {
      if (except !== "school" && state.school !== "all" && r.school !== state.school) return false;
      if (except !== "course" && state.course !== "all" && r.course !== state.course) return false;
      if (except !== "term" && state.term !== "all" && r.term !== state.term) return false;
      if (except !== "learner" && state.learner !== "all" && r.learner_type !== state.learner) return false;
      return true;
    });
  }

  function filteredRows() { return optionRows(null); }

  function theme() { return DF.palette(state.theme); }

  /* Enrollment threshold below which a rate is reported as low confidence. */
  function lowConfidence() {
    var n = CFG.lowConfidenceN;
    return (typeof n === "number" && n > 0) ? n : 30;
  }

  /* Term labels are free text ("24T1", "25Q4", "Spring 2024"), so order the
     filter by the same sort key the charts use instead of alphabetically. */
  function sortTermsByOrder(values) {
    var order = Object.create(null);
    DATA.rows.forEach(function (r) {
      if (order[r.term] === undefined || r.term_order > order[r.term]) order[r.term] = r.term_order;
    });
    return values.slice().sort(function (a, b) {
      var oa = order[a] === undefined ? -1 : order[a];
      var ob = order[b] === undefined ? -1 : order[b];
      return oa - ob || String(a).localeCompare(String(b));
    });
  }

  /* Missing learner-type values are retained, but belong after reported audiences
     wherever learner types appear as filter options or chart categories. */
  function sortLearnerTypes(values) {
    return values.slice().sort(function (a, b) {
      if (a === "Not reported") return b === "Not reported" ? 0 : 1;
      if (b === "Not reported") return -1;
      return String(a).localeCompare(String(b), undefined, { numeric: true });
    });
  }

  function courseLegendLabel(name) {
    var match = String(name).match(/^((?:[A-Za-z]+\s+)?\d+(?:\.\d+)?x)\b/);
    return match ? match[1] : name;
  }

  /* ---------------- micro helpers ---------------- */

  function animate(node, to, fmt) {
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || to === null || to === undefined || isNaN(to)) {
      node.textContent = fmt(to);
      return;
    }
    var start = null;
    var dur = 620;
    /* Guarantee the settled value even if requestAnimationFrame is throttled. */
    setTimeout(function () { node.textContent = fmt(to); }, dur + 120);
    function step(ts) {
      if (start === null) start = ts;
      var k = Math.min(1, (ts - start) / dur);
      var e = 1 - Math.pow(1 - k, 3);
      node.textContent = fmt(to * e);
      if (k < 1) requestAnimationFrame(step);
      else node.textContent = fmt(to);
    }
    requestAnimationFrame(step);
  }

  function mount(id, option) {
    var host = document.getElementById(id);
    if (!host) return;
    if (!option) {
      host.innerHTML = '<div class="empty">No data for the current selection.</div>';
      if (charts[id]) { charts[id].dispose(); delete charts[id]; }
      return;
    }
    var ch = charts[id];
    if (!ch) {
      host.innerHTML = "";
      ch = window.echarts.init(host, null, { renderer: "canvas" });
      charts[id] = ch;
    }
    ch.setOption(option, true);
  }

  function resizeAll() {
    requestAnimationFrame(function () {
      Object.keys(charts).forEach(function (k) {
        try { charts[k].resize(); } catch (e) { /* panel hidden */ }
      });
    });
  }

  /* Sparkline containers are rebuilt on every render, so their chart
     instances must be released first or they would draw into detached nodes. */
  function disposeCharts(prefix) {
    Object.keys(charts).forEach(function (k) {
      if (k.indexOf(prefix) !== 0) return;
      try { charts[k].dispose(); } catch (e) { /* already gone */ }
      delete charts[k];
    });
  }
  /* ---------------- chrome: filters and tabs ---------------- */

  function renderFilters() {
    var bar = document.getElementById("filterbar");
    bar.innerHTML = "";
    var dims = [
      { key: "school", field: "school", label: CFG.labels.school },
      { key: "course", field: "course", label: CFG.labels.course },
      { key: "term", field: "term", label: CFG.labels.term },
      { key: "learner", field: "learner_type", label: CFG.labels.learner }
    ];
    dims.forEach(function (d) {
      var values = D.distinct(optionRows(d.key), d.field);
      if (d.key === "term") values = sortTermsByOrder(values);
      if (d.key === "learner") values = sortLearnerTypes(values);
      if (values.length < 2) return;
      var wrap = DF.el("label", "field");
      wrap.appendChild(DF.el("span", null, d.label));
      var sel = document.createElement("select");
      sel.setAttribute("aria-label", d.label);
      var all = document.createElement("option");
      all.value = "all";
      all.textContent = "All";
      sel.appendChild(all);
      values.forEach(function (v) {
        var o = document.createElement("option");
        o.value = v;
        o.textContent = v;
        sel.appendChild(o);
      });
      if (values.indexOf(state[d.key]) === -1) state[d.key] = "all";
      sel.value = state[d.key];
      sel.addEventListener("change", function () {
        state[d.key] = sel.value;
        render();
      });
      wrap.appendChild(sel);
      bar.appendChild(wrap);
    });

    var reset = DF.el("button", "field-reset", "Reset");
    reset.type = "button";
    reset.addEventListener("click", function () {
      state.school = state.course = state.term = state.learner = "all";
      render();
    });
    bar.appendChild(reset);

    var q = DATA.quality || { rows: 0 };
    bar.appendChild(DF.el("span", "stamp",
      DF.int(q.rows) + " rows \u00b7 " + (DATA.meta.updated || "")));
  }

  function renderTabs() {
    var nav = document.getElementById("tabs");
    nav.innerHTML = "";
    (CFG.tabs || []).forEach(function (t) {
      var b = DF.el("button", "tab", t.label);
      b.type = "button";
      b.setAttribute("role", "tab");
      b.setAttribute("aria-selected", state.tab === t.id ? "true" : "false");
      b.addEventListener("click", function () { setTab(t.id); });
      nav.appendChild(b);
    });
  }

  function setTab(id) {
    state.tab = id;
    var panels = document.querySelectorAll(".tabpanel");
    for (var i = 0; i < panels.length; i++) {
      panels[i].hidden = panels[i].getAttribute("data-tab") !== id;
    }
    var rows = filteredRows();
    if (id === "schools") renderSchoolsTab(rows);
    else if (id === "programmes") renderProgrammesTab(rows);
    else if (id === "learners") renderLearnersTab(rows);
    else if (id === "methods") renderMethods();
    renderTabs();
    resizeAll();
    /* Shareable view: the tab is kept in the URL fragment. */
    try {
      history.replaceState(null, "", "#" + id);
    } catch (e) {
      try { window.location.hash = id; } catch (e2) { /* file:// restriction */ }
    }
  }

  /* ---------------- KPI band ---------------- */

  function kpi(o) {
    var card = DF.el("div", "kpi");
    card.appendChild(DF.el("div", "kpi-label", o.label));
    var value = DF.el("div", "kpi-value", "\u2014");
    card.appendChild(value);
    if (o.spark && o.spark.length > 1) {
      var holder = DF.el("div", "kpi-spark");
      var id = "kspark-" + o.id;
      holder.id = id;
      card.appendChild(holder);
      jobs.spark.push({ id: id, values: o.spark, color: o.color });
    }
    var foot = DF.el("div", "kpi-foot");
    if (o.delta !== undefined && o.delta !== null) {
      foot.appendChild(DF.el("span", "delta " + (o.delta >= 0 ? "up" : "down"), DF.signedPct(o.delta)));
      foot.appendChild(document.createTextNode(" vs previous term"));
    } else if (o.foot) {
      foot.textContent = o.foot;
    }
    card.appendChild(foot);
    jobs.counters.push({ node: value, to: o.value, fmt: o.fmt });
    return card;
  }

  function renderKpis(rows) {
    var host = document.getElementById("kpi-row");
    disposeCharts("kspark-");
    host.innerHTML = "";
    jobs.counters = [];
    jobs.spark = [];

    var m = D.metrics(rows);
    var terms = D.byTerm(rows);
    var last = terms[terms.length - 1];
    var prev = terms[terms.length - 2];
    var delta = (last && prev && last.m.passRate !== null && prev.m.passRate !== null)
      ? last.m.passRate - prev.m.passRate : null;
    var passTrend = terms.map(function (t) {
      return t.m.passRate === null ? null : t.m.passRate * 100;
    });
    var p = theme();
    var asPct = function (v) { return DF.pct(v / 100, 1); };

    var cards = [
      { id: "students", label: "Students", value: m.students, fmt: DF.int,
        foot: DF.int(m.n) + " enrollments" },
      { id: "enr", label: "Enrollments", value: m.n, fmt: DF.int,
        foot: D.distinct(rows, "school").length + " schools \u00b7 " +
              D.distinct(rows, "course").length + " " +
              String(CFG.labels.course || "course").toLowerCase() + "s" },
      { id: "pass", label: "Pass rate",
        value: m.passRate === null ? null : m.passRate * 100,
        fmt: asPct, delta: delta, spark: passTrend, color: p.accent },
      { id: "takeup", label: "Exam take-up",
        value: m.takeup === null ? null : m.takeup * 100, fmt: asPct,
        foot: DF.int(m.tested) + " of " + DF.int(m.n) + " with a proctored exam" },
      { id: "final", label: "Average final grade",
        value: m.avgFinal, fmt: function (v) { return DF.num(v, 1); },
        foot: "average exam " + DF.num(m.avgExam, 1) },
      { id: "tested", label: "Pass rate of those tested",
        value: m.passRateTested === null ? null : m.passRateTested * 100, fmt: asPct,
        foot: DF.int(m.testedPasses) + " passes among exam takers" }
    ];

    cards.forEach(function (c) { host.appendChild(kpi(c)); });

    jobs.counters.forEach(function (j) { animate(j.node, j.to, j.fmt); });
    jobs.spark.forEach(function (j) {
      mount(j.id, C.spark({
        values: j.values.filter(function (v) { return v !== null; }),
        color: j.color
      }));
    });
  }
  /* ---------------- overview blocks ---------------- */

  function renderHero(rows) {
    var terms = D.byTerm(rows);
    if (!terms.length) { mount("chart-hero", null); return; }
    var schools = D.distinct(rows, "school");
    var colors = schools.map(function (_, i) { return DF.colorAt(state.theme, i); });
    var opt = C.hero({
      p: theme(),
      categories: terms.map(function (t) { return t.label; }),
      colors: colors,
      stacks: schools.map(function (s, i) {
        return {
          name: s,
          color: colors[i],
          data: terms.map(function (t) {
            var n = 0;
            for (var j = 0; j < t.rows.length; j++) if (t.rows[j].school === s) n++;
            return n;
          })
        };
      }),
      line: {
        name: "Pass rate",
        data: terms.map(function (t) {
          return t.m.passRate === null ? null : +(t.m.passRate * 100).toFixed(1);
        })
      },
      passMark: CFG.passMark
    });
    mount("chart-hero", opt);
  }

  function buildFlags(rows) {
    var out = [];
    var rank = { alert: 0, warn: 1, info: 2, ok: 3 };
    var minCohort = 3;
    var highFailureRate = 0.30;
    var minFailureCount = 3;
    var declinePoints = -0.10;

    function push(level, text) { out.push({ level: level, text: text }); }

    function smallCohort(n) {
      return n < lowConfidence() ? " Small cohort (n=" + DF.int(n) + ")." : "";
    }

    function groupsBy(fields) {
      var groups = Object.create(null);
      rows.forEach(function (r) {
        var key = fields.map(function (field) { return r[field]; }).join("\u0001");
        if (!groups[key]) groups[key] = { rows: [], values: fields.map(function (field) { return r[field]; }) };
        groups[key].rows.push(r);
      });
      return Object.keys(groups).map(function (key) { return groups[key]; });
    }

    /* Missing proctored exams are immediately actionable: they can mean a missed
       sitting or a grade-upload issue. Keep the school, course and term together
       so the partner has a specific cohort to investigate. */
    groupsBy(["school", "course", "term"]).forEach(function (g) {
      var m = D.metrics(g.rows);
      var missed = m.n - m.tested;
      if (m.n < minCohort || !missed) return;
      push("alert", g.values[0] + " · " + g.values[2] + " · " + g.values[1] + ": " +
        DF.int(missed) + " of " + DF.int(m.n) + " enrollments missed the proctored exam (" +
        DF.pct(1 - m.takeup, 1) + ")." + smallCohort(m.n));
    });

    /* Pair the failure count with the rate so a large cohort and a small cohort
       are both readable without treating either statistic as decisive alone. */
    groupsBy(["school", "course"]).forEach(function (g) {
      var m = D.metrics(g.rows);
      var failed = m.n - m.passes;
      var failRate = m.n ? failed / m.n : null;
      if (m.n < minCohort || failed < minFailureCount || failRate === null || failRate < highFailureRate) return;
      push("alert", g.values[0] + " · " + g.values[1] + ": " + DF.int(failed) +
        " of " + DF.int(m.n) + " enrollments failed (" + DF.pct(failRate, 1) + ")." + smallCohort(m.n));
    });

    /* Use the latest two available terms, rather than excluding smaller partners.
       Enrollment counts and the small-cohort note provide the needed context. */
    D.termDeltas(rows, "school", 0).forEach(function (d) {
      if (d.delta === null || d.delta > declinePoints) return;
      push("warn", d.key + " pass rate fell " + DF.signedPct(d.delta) + " from " +
        d.prevTerm + " (n=" + DF.int(d.prevN) + ") to " + d.lastTerm +
        " (n=" + DF.int(d.lastN) + ")." + smallCohort(Math.min(d.prevN, d.lastN)));
    });

    out.sort(function (a, b) { return rank[a.level] - rank[b.level]; });
    if (!out.length) push("ok", "No missed exams, high-failure cohorts, or large recent declines in the current selection.");
    return out.slice(0, 5);
  }

  function renderWatchlist(rows) {
    var host = document.getElementById("watchlist");
    host.innerHTML = "";
    var labels = { alert: "Check", warn: "Watch", info: "Note", ok: "Clear" };
    buildFlags(rows).forEach(function (f) {
      var li = document.createElement("li");
      li.appendChild(DF.el("span", "chip " + f.level, labels[f.level] || f.level));
      var text = DF.el("span");
      text.textContent = f.text;
      li.appendChild(text);
      host.appendChild(li);
    });
  }

  function renderSchoolCards(rows) {
    var host = document.getElementById("school-cards");
    disposeCharts("sspark-");
    host.innerHTML = "";
    var groups = D.groupMetrics(rows, "school").sort(function (a, b) { return b.m.n - a.m.n; });
    if (!groups.length) {
      host.appendChild(DF.el("div", "empty", "No data for the current selection."));
      return;
    }
    var aggregate = D.metrics(rows);
    var nMin = lowConfidence();
    groups.forEach(function (g, i) {
      var card = DF.el("div", "school-card");
      var head = DF.el("div", "school-card-head");
      head.appendChild(DF.el("div", "school-card-name", g.key));

      /* Compare with the aggregate rather than the pass mark: the useful
         question for the team is who sits above or below the group. */
      var gap = (aggregate.passRate === null || g.m.passRate === null)
        ? null : g.m.passRate - aggregate.passRate;
      var level = gap === null ? "info" : (gap >= 0.02 ? "ok" : (gap <= -0.02 ? "alert" : "info"));
      head.appendChild(DF.el("span", "chip " + level,
        gap === null ? "no data"
          : (level === "ok" ? "ahead of average" : (level === "alert" ? "behind average" : "in line"))));
      card.appendChild(head);

      var metrics = DF.el("div", "school-metrics");
      [["Students", DF.int(g.m.students)],
       ["Enrollments", DF.int(g.m.n)],
       ["Pass rate", DF.pct(g.m.passRate, 1)],
       ["Vs all schools", DF.signedPct(gap)],
       ["Exam present", DF.pct(g.m.takeup, 1)],
       ["Sample", g.m.n >= nMin ? "OK" : "Low (" + DF.int(g.m.n) + ")"]].forEach(function (pair) {
        var cell = DF.el("div");
        cell.appendChild(DF.el("div", "mini-label", pair[0]));
        cell.appendChild(DF.el("div", "mini-value", pair[1]));
        metrics.appendChild(cell);
      });
      card.appendChild(metrics);

      var spark = DF.el("div", "school-spark");
      var id = "sspark-" + i;
      spark.id = id;
      card.appendChild(spark);
      host.appendChild(card);

      var terms = D.byTerm(g.rows);
      mount(id, terms.length > 1 ? C.spark({
        values: terms.map(function (t) {
          return t.m.passRate === null ? 0 : t.m.passRate * 100;
        }),
        color: DF.colorAt(state.theme, i)
      }) : null);
    });
  }
  /* ---------------- tables ---------------- */

  function buildTable(hostId, tid, columns, data) {
    var host = document.getElementById(hostId);
    if (!host) return;
    host.innerHTML = "";
    if (!data || !data.length) {
      host.appendChild(DF.el("div", "empty", "No rows match the current filters."));
      return;
    }
    var sort = state.sort[tid] || { key: columns[1] ? columns[1].key : columns[0].key, dir: "desc" };
    state.sort[tid] = sort;
    var sorted = data.slice().sort(function (a, b) {
      var av = a[sort.key], bv = b[sort.key];
      if (typeof av === "string" || typeof bv === "string") {
        return String(av).localeCompare(String(bv)) * (sort.dir === "asc" ? 1 : -1);
      }
      var an = (av === null || av === undefined || isNaN(av)) ? -Infinity : av;
      var bn = (bv === null || bv === undefined || isNaN(bv)) ? -Infinity : bv;
      return (an - bn) * (sort.dir === "asc" ? 1 : -1);
    });

    var table = DF.el("table", "grid-table");
    var thead = document.createElement("thead");
    var trh = document.createElement("tr");
    columns.forEach(function (c, idx) {
      var th = DF.el("th", null, c.label);
      if (idx === 0) { trh.appendChild(th); return; }
      if (sort.key === c.key) th.setAttribute("data-dir", sort.dir);
      th.addEventListener("click", function () {
        state.sort[tid] = {
          key: c.key,
          dir: (sort.key === c.key && sort.dir === "desc") ? "asc" : "desc"
        };
        buildTable(hostId, tid, columns, data);
      });
      trh.appendChild(th);
    });
    thead.appendChild(trh);
    table.appendChild(thead);

    var tbody = document.createElement("tbody");
    sorted.forEach(function (row) {
      var tr = document.createElement("tr");
      columns.forEach(function (c, idx) {
        var td = document.createElement("td");
        var value = row[c.key];
        if (idx === 0) {
          td.textContent = value;
        } else if (c.bar) {
          var wrap = DF.el("div", "cell-bar");
          var track = DF.el("span", "track");
          var fill = DF.el("span", "fill");
          var ratio = (value === null || value === undefined || isNaN(value)) ? 0 : value;
          fill.className = "fill" + (ratio < 0.4 ? " low" : (ratio < 0.6 ? " mid" : ""));
          fill.style.width = Math.max(0, Math.min(100, ratio * 100)) + "%";
          track.appendChild(fill);
          wrap.appendChild(track);
          wrap.appendChild(DF.el("span", null, c.format ? c.format(value, row) : DF.pct(value, 1)));
          td.appendChild(wrap);
        } else {
          td.textContent = c.format ? c.format(value, row)
            : (value === null || value === undefined ? DF.DASH : value);
          if (c.strong) td.classList.add("cell-strong");
          if (c.align === "left") td.classList.add("cell-left");
        }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    host.appendChild(table);
  }

  var asRatio = function (v) { return DF.pct(v, 1); };
  var asNum = function (v) { return DF.num(v, 1); };

  var SCHOOL_COLUMNS = [
    { key: "school", label: "School" },
    { key: "students", label: "Students", format: DF.int },
    { key: "n", label: "Enrollments", format: DF.int },
    { key: "passRate", label: "Pass rate", bar: true, format: asRatio },
    { key: "missedExamCount", label: "Missed exams", format: DF.int },
    { key: "missedExamRate", label: "Missed exam share", bar: true, format: asRatio },
    { key: "delta", label: "Change vs prev. term", format: function (v) { return DF.signedPct(v); } },
    { key: "confidence", label: "Sample" }
  ];

  var PROGRAMME_COLUMNS = [
    { key: "name", label: "Course", align: "left" },
    { key: "schools", label: "Schools", format: DF.int },
    { key: "students", label: "Students", format: DF.int },
    { key: "n", label: "Enrollments", format: DF.int },
    { key: "passRate", label: "Pass rate", bar: true, format: asRatio },
    { key: "passDelta", label: "Vs all schools", format: function (v) { return DF.signedPct(v); } },
    { key: "termChange", label: "Latest term change", format: function (v) { return DF.signedPct(v); } },
    { key: "takeup", label: "Exam present", format: function (v) { return DF.pct(v, 1); } },
    { key: "avgFinal", label: "Avg final", format: asNum },
    { key: "avgExam", label: "Avg exam", format: asNum },
    { key: "grading", label: "Grading" },
    { key: "confidence", label: "Sample" }
  ];

  var LEARNER_COLUMNS = [
    { key: "learner", label: "Learner type" },
    { key: "schools", label: "Schools", format: DF.int },
    { key: "students", label: "Students", format: DF.int },
    { key: "n", label: "Enrollments", format: DF.int },
    { key: "passRate", label: "Pass rate", bar: true, format: asRatio },
    { key: "takeup", label: "Exam take-up", bar: true, format: asRatio },
    { key: "avgFinal", label: "Avg final", format: asNum }
  ];

  function schoolRows(rows) {
    var deltas = {};
    D.termDeltas(rows, "school", 0).forEach(function (d) { deltas[d.key] = d; });
    var aggregate = D.metrics(rows);
    var nMin = lowConfidence();
    return D.groupMetrics(rows, "school").map(function (g) {
      var d = deltas[g.key] || {};
      return {
        school: g.key,
        students: g.m.students,
        n: g.m.n,
        passRate: g.m.passRate,
        passDelta: (aggregate.passRate === null || g.m.passRate === null)
          ? null : g.m.passRate - aggregate.passRate,
        takeup: g.m.takeup,
        missedExamCount: g.m.n - g.m.tested,
        missedExamRate: g.m.n ? 1 - g.m.takeup : null,
        passRateTested: g.m.passRateTested,
        avgFinal: g.m.avgFinal,
        avgExam: g.m.avgExam,
        delta: d.delta === undefined ? null : d.delta,
        lastTerm: d.lastTerm || null,
        prevTerm: d.prevTerm || null,
        lastPassRate: d.lastPassRate === undefined ? null : d.lastPassRate,
        prevPassRate: d.prevPassRate === undefined ? null : d.prevPassRate,
        lastN: d.lastN === undefined ? null : d.lastN,
        prevN: d.prevN === undefined ? null : d.prevN,
        confidence: g.m.n >= nMin ? "OK" : "Low (n=" + g.m.n + ")"
      };
    });
  }

  function programmeRows(rows) {
    var aggregate = D.metrics(rows);
    var deltas = {};
    D.termDeltas(rows, "course", 0).forEach(function (d) { deltas[d.key] = d; });
    var nMin = lowConfidence();
    return D.groupMetrics(rows, "course").map(function (g) {
      var d = deltas[g.key] || {};
      var special = g.rows.some(function (r) { return r.special; });
      return {
        name: g.key,
        schools: D.distinct(g.rows, "school").length,
        students: g.m.students,
        n: g.m.n,
        passRate: g.m.passRate,
        passDelta: (aggregate.passRate === null || g.m.passRate === null)
          ? null : g.m.passRate - aggregate.passRate,
        termChange: d.delta === undefined ? null : d.delta,
        takeup: g.m.takeup,
        avgFinal: g.m.avgFinal,
        avgExam: g.m.avgExam,
        grading: special ? "special" : "standard",
        confidence: g.m.n >= nMin ? "OK" : "Low (n=" + g.m.n + ")"
      };
    });
  }

  function learnerRows(rows) {
    return D.groupMetrics(rows, "learner_type").map(function (g) {
      return {
        learner: g.key,
        schools: D.distinct(g.rows, "school").length,
        students: g.m.students,
        n: g.m.n,
        passRate: g.m.passRate,
        takeup: g.m.takeup,
        avgFinal: g.m.avgFinal
      };
    });
  }
  /* ---------------- tab: schools ---------------- */

  function renderSchoolsTab(rows) {
    var p = theme();
    var list = schoolRows(rows).sort(function (a, b) { return b.n - a.n; });
    var labels = list.map(function (r) { return r.school + " (n=" + DF.int(r.n) + ")"; });
    var colors = list.map(function (_, i) { return DF.colorAt(state.theme, i); });

    mount("chart-school-enrollment", list.length ? C.doughnut({
      p: p,
      centerText: DF.int(D.metrics(rows).n),
      centerSubtext: "total enrollments",
      data: list.map(function (r) {
        return { name: r.school, fullName: r.school, value: r.n };
      }),
      colors: colors
    }) : null);

    mount("chart-school-pass-rate", list.length ? C.hbars({
      p: p,
      labels: labels,
      values: list.map(function (r) { return r.passRate === null ? 0 : +(r.passRate * 100).toFixed(1); }),
      colors: colors
    }) : null);

    mount("chart-school-missed-exams", list.length ? C.hbars({
      p: p,
      labels: labels,
      values: list.map(function (r) { return r.missedExamRate === null ? 0 : +(r.missedExamRate * 100).toFixed(1); }),
      colors: colors,
      labelFormatter: function (d) {
        var r = list[d.dataIndex];
        return DF.int(r.missedExamCount) + " · " + DF.pct(r.missedExamRate, 1);
      },
      tooltipFormatter: function (d) {
        var r = list[d.dataIndex];
        return "<b>" + r.school + "</b><br/>Missed proctored exam: " + DF.int(r.missedExamCount) +
          " of " + DF.int(r.n) + " enrollments (" + DF.pct(r.missedExamRate, 1) + ")";
      }
    }) : null);

    var deltas = list.filter(function (r) { return r.delta !== null; });
    mount("chart-school-term-change", deltas.length ? C.beforeAfter({
      p: p,
      labels: deltas.map(function (r) { return r.school; }),
      items: deltas.map(function (r) {
        var low = r.prevN < lowConfidence() || r.lastN < lowConfidence();
        return {
          previous: +(r.prevPassRate * 100).toFixed(1),
          latest: +(r.lastPassRate * 100).toFixed(1),
          previousLabel: r.prevTerm + " " + DF.pct(r.prevPassRate, 0) + (r.prevN < lowConfidence() ? " · Low n" : ""),
          latestLabel: r.lastTerm + " " + DF.pct(r.lastPassRate, 0) + (r.lastN < lowConfidence() ? " · Low n" : ""),
          lowPrevious: r.prevN < lowConfidence(),
          lowLatest: r.lastN < lowConfidence(),
          tooltip: "<b>" + r.school + "</b><br/>" +
            r.prevTerm + ": " + DF.pct(r.prevPassRate, 1) + " (n=" + DF.int(r.prevN) + ")<br/>" +
            r.lastTerm + ": " + DF.pct(r.lastPassRate, 1) + " (n=" + DF.int(r.lastN) + ")<br/>" +
            "Change: " + DF.signedPct(r.delta) +
            (low ? "<br/><span style=\"color:#a36200\">Low confidence: a compared term has fewer than " + DF.int(lowConfidence()) + " enrollments.</span>" : "")
        };
      })
    }) : null);
  }

  /* ---------------- tab: courses ---------------- */

  function renderProgrammesTab(rows) {
    var p = theme();
    var aggregate = D.metrics(rows);
    var list = programmeRows(rows);

    var byVolume = list.slice().sort(function (a, b) { return b.n - a.n; });
    mount("chart-programme-enrollment", byVolume.length ? C.doughnut({
      p: p,
      centerText: DF.int(aggregate.n),
      centerSubtext: "total enrollments",
      data: byVolume.map(function (r) {
        return {
          name: courseLegendLabel(r.name),
          fullName: r.name,
          value: r.n
        };
      }),
      colors: byVolume.map(function (_, i) { return DF.colorAt(state.theme, i); })
    }) : null);

    /* Show every course with a rate. Enrollment counts and the Sample column
       identify small cohorts without hiding their results. */
    var comparable = list.filter(function (r) {
      return r.passRate !== null;
    }).sort(function (a, b) { return b.passRate - a.passRate; });

    mount("chart-programmes", comparable.length ? C.hbars({
      p: p,
      labels: comparable.map(function (r) { return r.name + " (n=" + DF.int(r.n) + ")"; }),
      values: comparable.map(function (r) { return +(r.passRate * 100).toFixed(1); }),
      colors: comparable.map(function (_, i) { return DF.colorAt(state.theme, i); }),
      refValue: aggregate.passRate === null ? null : +(aggregate.passRate * 100).toFixed(1),
      refLabel: "all schools " + DF.pct(aggregate.passRate, 1)
    }) : null);

    var schools = D.distinct(rows, "school");
    var cells = [];
    byVolume.forEach(function (prog, yi) {
      schools.forEach(function (s, xi) {
        var m = D.metrics(rows.filter(function (r) {
          return r.course === prog.name && r.school === s;
        }));
        if (!m.n || m.passRate === null) return;
        cells.push([xi, yi, +(m.passRate * 100).toFixed(1),
          m.avgFinal === null ? null : +m.avgFinal.toFixed(1), m.n]);
      });
    });
    mount("chart-heatmap", cells.length ? C.heatmap({
      p: p,
      schools: schools,
      courses: byVolume.map(function (r) { return r.name; }),
      yLabels: byVolume.map(function (r) { return r.name + " (" + DF.int(r.n) + ")"; }),
      data: cells,
      scale: state.theme === "dark"
        ? ["#16283a", "#1d3a52", "#27536f", "#356f92", "#4894b8"]
        : ["#eef6f9", "#cfe6ee", "#a9d0e0", "#7fb2ca", "#5a94b2"]
    }) : null);

    var learners = sortLearnerTypes(D.distinct(rows, "learner_type"));
    var biggest = byVolume.slice(0, 4);
    var series = biggest.map(function (prog) {
      return {
        name: courseLegendLabel(prog.name),
        fullName: prog.name,
        data: learners.map(function (l) {
          var m = D.metrics(rows.filter(function (r) {
            return r.course === prog.name && r.learner_type === l;
          }));
          return m.passRate === null ? null : {
            value: +(m.passRate * 100).toFixed(1),
            n: m.n,
            low: m.n < lowConfidence()
          };
        })
      };
    });
    mount("chart-programme-learner",
      series.some(function (s) { return s.data.some(function (v) { return v !== null; }); })
        ? C.grouped({
            p: p,
            categories: learners,
            series: series,
            colors: biggest.map(function (_, i) { return DF.colorAt(state.theme, i); }),
            gridTop: 68,
            yMax: 112,
            labelFormatter: function (d) {
              var point = d.data;
              return point && point.low ? Number(point.value).toFixed(0) + "%\nLow n=" + DF.int(point.n) : "";
            },
            tooltipFormatter: function (params) {
              var lines = ["<b>" + DF.escapeHtml(params[0].axisValue) + "</b>"];
              params.forEach(function (item) {
                var point = item.data;
                if (!point || point.value === null || point.value === undefined) return;
                lines.push(item.marker + " " + DF.escapeHtml(biggest[item.seriesIndex].name) + ": " +
                  Number(point.value).toFixed(1) + "% (n=" + DF.int(point.n) + ")" +
                  (point.low ? " <span style=\"color:#a36200\">Low n</span>" : ""));
              });
              return lines.join("<br/>");
            }
          })
        : null);

    if (!state.sort.programmes) state.sort.programmes = { key: "passRate", dir: "desc" };
    buildTable("table-programmes", "programmes", PROGRAMME_COLUMNS, list);
  }
  /* ---------------- tab: learners ---------------- */

  function renderLearnersTab(rows) {
    var p = theme();
    var learners = sortLearnerTypes(D.distinct(rows, "learner_type"));
    var schools = D.distinct(rows, "school");

    var entries = schools.map(function (s, i) {
      var data = learners.map(function (l) {
        var m = D.metrics(rows.filter(function (r) {
          return r.learner_type === l && r.school === s;
        }));
        return m.n ? +(m.passRate * 100).toFixed(1) : null;
      });
      return { name: s, data: data, color: DF.colorAt(state.theme, i) };
    }).filter(function (e) {
      return e.data.some(function (v) { return v !== null; });
    });

    mount("chart-learner", entries.length ? C.grouped({
      p: p,
      categories: learners,
      series: entries.map(function (e) { return { name: e.name, data: e.data }; }),
      colors: entries.map(function (e) { return e.color; })
    }) : null);

    var groups = D.groupMetrics(rows, "school");
    mount("chart-takeup", groups.length ? C.hbars({
      p: p,
      labels: groups.map(function (g) { return g.key; }),
      values: groups.map(function (g) {
        return g.m.takeup === null ? 0 : +(g.m.takeup * 100).toFixed(1);
      }),
      colors: groups.map(function (_, i) { return DF.colorAt(state.theme, i); })
    }) : null);

    buildTable("table-learners", "learners", LEARNER_COLUMNS, learnerRows(rows));
  }

  /* ---------------- tab: data and methods ---------------- */

  function renderMethods() {
    var q = DATA.quality || {};
    var defs = [
      ["Students", "Distinct student identifiers in the selection, counted within each school: the same id at two schools is two students."],
      ["Enrollments", "One row per student, course and term. Enrollment counts provide the context for every percentage on the dashboard."],
      ["Course", "One named course, aggregated across every school that runs it. Use the Course filter to work on a single course."],
      ["Enrollment share", "The school and course doughnut charts show how the current filtered enrollments are distributed. Each slice is one school or course; the centre number is the total enrollments currently in view. Slice size shows volume, not performance."],
      ["Pass rate", "Enrollments with a final grade of at least " + CFG.passMark + ", divided by all enrollments. An enrollment without a final grade counts as not passed."],
      ["Compared with overall", "On the course pass-rate chart, the dashed line is the overall pass rate across everything currently in view. It is a comparison point, not a target or pass threshold."],
      ["Missed proctored exams", "Enrollments without a recorded proctored exam grade. This is a participation or data-completeness check, not a direct measure of academic performance."],
      ["Latest pass-rate change by school", "Each school is compared with its own two latest available terms. The chart shows both pass rates and their enrollment counts, so the direction and starting point are visible. Partner term labels are not treated as equivalent across schools."],
      ["Cohort size and low confidence", "A cohort is the group behind a result. Schools, courses, or term comparisons with fewer than " + lowConfidence() + " enrollments are labelled low confidence because a small number of results can shift the percentage sharply."],
      ["Exam present / exam take-up", "The share of enrollments carrying a proctored exam grade. It remains available as a supporting participation measure and in exports."],
      ["Pass rate of those tested", "Passes divided by enrollments with a recorded proctored exam grade. It is an overview diagnostic for separating participation from performance, not the main school-comparison metric."],
      ["Average final and exam grade", "Arithmetic mean over enrollments where the value is present. Missing values are excluded from the mean, never treated as zero."],
      ["Learner type not reported", "The source data did not supply a learner-type value. These enrollments remain included in totals and charts; the dashboard does not infer another category."],
      ["Grade bands", (CFG.bands || []).map(function (b) { return b.label; }).join(" / ") + "."],
      ["Implied online score", "Reconstructed from the configured exam and online-content weights. A value outside 0-100 signals a row that does not follow the stated weighting; those rows are counted rather than corrected."],
      ["Special grading", "Any row whose grading scheme contains \"special\" - or whose course is listed in the configuration as special - is reported separately and excluded from the exam-against-final scatter, because the weight boundaries do not apply to it."],
      ["Watchlist", "Rule-based operational flags: missed proctored exams in a school-course-term cohort, at least three failures and a failure rate of 30% or more in a school-course cohort, and school pass-rate falls of 10 points or more between available terms. Counts are shown in every alert."],
      ["Traceability", "Rows keep their school, course and term exactly as supplied. Quality counters are shown rather than silently repaired."]
    ];

    var hostDefs = document.getElementById("defs");
    hostDefs.innerHTML = "";
    defs.forEach(function (pair) {
      hostDefs.appendChild(DF.el("dt", null, pair[0]));
      hostDefs.appendChild(DF.el("dd", null, pair[1]));
    });

    var rowsQ = [
      ["Rows received", DF.int(q.received)],
      ["Rows dropped (no school or course)", DF.int(q.dropped)],
      ["Duplicates removed", DF.int(q.duplicates)],
      ["Rows analysed", DF.int(q.rows)],
      ["Enrollments without a final grade", DF.int(q.missingFinal)],
      ["Enrollments without a proctored exam grade", DF.int(q.missingExam)],
      ["Grades outside 0-100", DF.int(q.outOfRange)],
      ["Implied online score outside 0-100", DF.int(q.inconsistent)],
      ["Rows under a special grading scheme", DF.int(q.special)],
      ["Grade scale", q.scale === 100
        ? "0-1 in the file, rescaled to 0-100 (" + DF.int(q.rescaled) + " rows)"
        : "0-100 as supplied"]
    ];
    var hostQ = document.getElementById("table-quality");
    hostQ.innerHTML = "";
    var table = DF.el("table", "grid-table");
    var tbody = document.createElement("tbody");
    rowsQ.forEach(function (pair) {
      var tr = document.createElement("tr");
      tr.appendChild(DF.el("td", null, pair[0]));
      tr.appendChild(DF.el("td", "cell-strong", pair[1]));
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    hostQ.appendChild(table);

    var hostReuse = document.getElementById("reuse");
    hostReuse.innerHTML = "";
    var ol = document.createElement("ol");
    [
      "Put the incoming file in <code>data/raw/</code> untouched, then clean it into a tidy table with one row per student, course and term.",
      "Run <code>node dashboard/tools/build-data.mjs</code> to regenerate <code>data/data.js</code> from the cleaned CSV. Plain JavaScript, no dependencies and no build step: it only writes the data file the page loads.",
      "For a new term only, re-run that script - or drop the CSV onto this page. Headers are matched automatically and 0-1 grades are rescaled to 0-100 on load.",
      "Only <code>config/dashboard.config.js</code> describes the course dashboard: labels, dimensions, pass mark, exam weight, grade bands, special courses and the low-confidence threshold.",
      "For another course set, copy the root <code>index.html</code> and <code>dashboard/</code> folder, then swap the config and data. No component or chart code changes."
    ].forEach(function (step) {
      var li = document.createElement("li");
      li.innerHTML = step;
      ol.appendChild(li);
    });
    hostReuse.appendChild(ol);
  }
  /* ---------------- export ---------------- */

  function download(name, text) {
    var blob = new Blob([text], { type: "text/csv;charset=utf-8;" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function csvCell(v) {
    var s = v === null || v === undefined ? "" : String(v);
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function exportTable(filename, columns, rows) {
    var lines = [columns.map(function (c) { return csvCell(c.label); }).join(",")];
    rows.forEach(function (r) {
      lines.push(columns.map(function (c) {
        var v = r[c.key];
        return csvCell(c.format ? c.format(v, r) : v);
      }).join(","));
    });
    download(filename, lines.join("\n"));
  }

  var fixed = function (d) {
    return function (v) { return v === null || v === undefined || isNaN(v) ? "" : Number(v).toFixed(d); };
  };

  function exportSchoolCSV() {
    exportTable("schools-" + DF.today() + ".csv", [
      { label: "school", key: "school" },
      { label: "students", key: "students" },
      { label: "enrollments", key: "n" },
      { label: "pass_rate", key: "passRate", format: fixed(4) },
      { label: "missed_proctored_exam_count", key: "missedExamCount" },
      { label: "missed_proctored_exam_share", key: "missedExamRate", format: fixed(4) },
      { label: "pass_rate_among_exam_takers", key: "passRateTested", format: fixed(4) },
      { label: "pass_rate_change_pts", key: "delta", format: function (v) { return v === null || isNaN(v) ? "" : (v * 100).toFixed(2); } },
      { label: "previous_term", key: "prevTerm" },
      { label: "previous_term_enrollments", key: "prevN" },
      { label: "latest_term", key: "lastTerm" },
      { label: "latest_term_enrollments", key: "lastN" },
      { label: "sample", key: "confidence" }
    ], schoolRows(filteredRows()));
  }

  function exportProgrammeCSV() {
    var pts = function (v) { return v === null || v === undefined || isNaN(v) ? "" : (v * 100).toFixed(2); };
    exportTable("courses-" + DF.today() + ".csv", [
      { label: "course", key: "name" },
      { label: "schools", key: "schools" },
      { label: "students", key: "students" },
      { label: "enrollments", key: "n" },
      { label: "pass_rate", key: "passRate", format: fixed(4) },
      { label: "pass_rate_vs_all_pts", key: "passDelta", format: pts },
      { label: "latest_term_change_pts", key: "termChange", format: pts },
      { label: "exam_present", key: "takeup", format: fixed(4) },
      { label: "avg_final", key: "avgFinal", format: fixed(2) },
      { label: "avg_exam", key: "avgExam", format: fixed(2) },
      { label: "grading", key: "grading" },
      { label: "sample", key: "confidence" }
    ], programmeRows(filteredRows()));
  }

  function exportLearnerCSV() {
    exportTable("learner-types-" + DF.today() + ".csv", [
      { label: "learner_type", key: "learner" },
      { label: "schools", key: "schools" },
      { label: "students", key: "students" },
      { label: "enrollments", key: "n" },
      { label: "pass_rate", key: "passRate", format: fixed(4) },
      { label: "exam_takeup", key: "takeup", format: fixed(4) },
      { label: "avg_final", key: "avgFinal", format: fixed(2) }
    ], learnerRows(filteredRows()));
  }

  function exportRowsCSV() {
    exportTable("rows-in-view-" + DF.today() + ".csv", [
      { label: "school", key: "school" },
      { label: "student_id", key: "student_id" },
      { label: "learner_type", key: "learner_type" },
      { label: "course", key: "course" },
      { label: "term", key: "term" },
      { label: "term_order", key: "term_order" },
      { label: "final_grade", key: "final" },
      { label: "proctored_exam_grade", key: "exam" },
      { label: "exam_taken", key: "exam_taken", format: function (v) { return v ? 1 : 0; } },
      { label: "special_grading", key: "special", format: function (v) { return v ? 1 : 0; } },
      { label: "implied_online_score", key: "implied_online" },
      { label: "passed", key: "pass", format: function (v) { return v ? 1 : 0; } },
      { label: "grade_band", key: "band" }
    ], filteredRows());
  }
  /* ---------------- CSV import (reuse without a developer) ---------------- */

  function parseCSV(text) {
    var rows = [], cur = [], val = "", inQuotes = false;
    text = String(text).replace(/^\uFEFF/, "");
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') { val += '"'; i++; }
          else inQuotes = false;
        } else val += c;
      } else if (c === '"') {
        inQuotes = true;
      } else if (c === "," || c === ";") {
        cur.push(val); val = "";
      } else if (c === "\n") {
        cur.push(val); rows.push(cur); cur = []; val = "";
      } else if (c !== "\r") {
        val += c;
      }
    }
    if (val.length || cur.length) { cur.push(val); rows.push(cur); }
    if (!rows.length) return [];

    var header = rows.shift().map(function (h) { return h.trim(); });
    var out = [];
    rows.forEach(function (r) {
      var empty = r.every(function (x) { return String(x).trim() === ""; });
      if (empty) return;
      var o = {};
      header.forEach(function (h, i) { o[h] = r[i] === undefined ? "" : String(r[i]).trim(); });
      out.push(o);
    });
    return out;
  }

  function mapColumns(records) {
    var aliases = CFG.csvAliases || {};
    if (!records.length) return [];
    var norm = {};
    Object.keys(records[0]).forEach(function (k) {
      norm[k.toLowerCase().replace(/[^a-z0-9]/g, "")] = k;
    });
    var index = {};
    Object.keys(aliases).forEach(function (field) {
      var list = aliases[field];
      for (var i = 0; i < list.length; i++) {
        if (norm[list[i]]) { index[field] = norm[list[i]]; return; }
      }
    });
    return records.map(function (rec) {
      var out = {};
      Object.keys(index).forEach(function (field) { out[field] = rec[index[field]]; });
      return out;
    });
  }

  function notify(msg) {
    var s = document.getElementById("data-stamp");
    if (!s) return;
    s.textContent = msg;
    s.style.color = "var(--danger)";
    setTimeout(function () { s.style.color = ""; }, 5000);
  }

  function readFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var records = parseCSV(reader.result || "");
      var mapped = mapColumns(records);
      if (!mapped.length) { notify("No rows found in " + file.name); return; }

      var hasSchool = false, hasId = false;
      mapped.forEach(function (r) {
        if (r.school) hasSchool = true;
        if (r.student_id) hasId = true;
      });
      if (!hasSchool) {
        var base = file.name.replace(/\.[^.]+$/, "");
        mapped.forEach(function (r) { r.school = base; });
      }
      if (!hasId) {
        mapped.forEach(function (r, i) { r.student_id = "row-" + i; });
      }

      loadDataset({ meta: { updated: DF.today(), source: file.name }, rows: mapped });
      render();
      setTab(state.tab);
    };
    reader.onerror = function () { notify("Could not read " + file.name); };
    reader.readAsText(file);
  }

  /* ---------------- theme, render, boot ---------------- */

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.theme);
    try { window.localStorage.setItem("dashboard-theme", state.theme); } catch (e) { /* private mode */ }
  }

  function render() {
    var rows = filteredRows();
    renderFilters();
    renderTabs();
    renderKpis(rows);
    renderHero(rows);
    renderWatchlist(rows);
    renderSchoolCards(rows);
    buildTable("table-schools", "schools", SCHOOL_COLUMNS, schoolRows(rows));
    renderSchoolsTab(rows);
    renderProgrammesTab(rows);
    renderLearnersTab(rows);
    renderMethods();
    resizeAll();

    var foot = document.getElementById("foot-text");
    if (foot) foot.textContent = CFG.footer || "";
    var stamp = document.getElementById("data-stamp");
    if (stamp) stamp.textContent = "Data: " + (DATA.meta.updated || DF.DASH);
    var count = document.getElementById("foot-count");
    if (count) {
      count.textContent = DF.int(rows.length) + " of " + DF.int(DATA.rows.length) + " rows in view";
    }
  }
  function bindChrome() {
    var themeBtn = document.getElementById("btn-theme");
    if (themeBtn) {
      themeBtn.addEventListener("click", function () {
        state.theme = state.theme === "light" ? "dark" : "light";
        applyTheme();
        render();
        setTab(state.tab);
      });
    }

    var input = document.getElementById("file-input");
    var csvBtn = document.getElementById("btn-csv");
    if (csvBtn && input) {
      csvBtn.addEventListener("click", function () { input.click(); });
      input.addEventListener("change", function () {
        if (input.files && input.files[0]) readFile(input.files[0]);
        input.value = "";
      });
    }

    var bind = function (id, fn) {
      var b = document.getElementById(id);
      if (b) b.addEventListener("click", fn);
    };
    bind("btn-export-schools", exportSchoolCSV);
    bind("btn-export-programmes", exportProgrammeCSV);
    bind("btn-export-learners", exportLearnerCSV);
    bind("btn-export-filtered", exportRowsCSV);

    var depth = 0;
    window.addEventListener("dragenter", function (e) {
      e.preventDefault();
      depth++;
      document.body.classList.add("dragging");
    });
    window.addEventListener("dragover", function (e) { e.preventDefault(); });
    window.addEventListener("dragleave", function (e) {
      e.preventDefault();
      depth = Math.max(0, depth - 1);
      if (!depth) document.body.classList.remove("dragging");
    });
    window.addEventListener("drop", function (e) {
      e.preventDefault();
      depth = 0;
      document.body.classList.remove("dragging");
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        readFile(e.dataTransfer.files[0]);
      }
    });

    var timer = null;
    window.addEventListener("resize", function () {
      clearTimeout(timer);
      timer = setTimeout(resizeAll, 150);
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") document.body.classList.remove("dragging");
    });
  }

  function boot() {
    if (!window.echarts) {
      var kpiHost = document.getElementById("kpi-row");
      if (kpiHost) {
        kpiHost.innerHTML = '<div class="empty">The chart library could not be loaded. ' +
          'Keep assets/vendor/echarts.min.js next to index.html, or allow the CDN fallback.</div>';
      }
      return;
    }

    try {
      var saved = window.localStorage.getItem("dashboard-theme");
      if (saved === "dark" || saved === "light") state.theme = saved;
    } catch (e) { /* private mode */ }
    applyTheme();

    var title = document.getElementById("dash-title");
    if (title && CFG.title) title.textContent = CFG.title;
    var sub = document.getElementById("dash-subtitle");
    if (sub && CFG.subtitle) sub.textContent = CFG.subtitle;
    document.title = (CFG.title || "Dashboard") + (CFG.org ? " \u00b7 " + CFG.org : "");

    loadDataset(window.DASHBOARD_DATA);
    bindChrome();
    render();

    var wanted = String(window.location.hash || "").replace("#", "");
    if (wanted === "courses") wanted = "programmes"; /* links saved before the rename */
    var valid = (CFG.tabs || []).some(function (t) { return t.id === wanted; });
    setTab(valid ? wanted : "overview");
  }

  window.DASHBOARD_BOOT = boot;
  if (window.echarts) boot();
})();
