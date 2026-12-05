/* ECharts option builders. Each builder is pure: data in, option out. */
window.CHARTS = (function () {
  "use strict";

  var FONT = "Inter, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif";

  function base(p) {
    return { textStyle: { fontFamily: FONT, color: p.ink2 }, animationDuration: 520, animationEasing: "cubicOut" };
  }

  function tip(p, trigger) {
    return {
      trigger: trigger || "axis",
      backgroundColor: p.surface,
      borderColor: p.line,
      borderWidth: 1,
      padding: [8, 11],
      textStyle: { color: p.ink, fontSize: 12, fontFamily: FONT },
      extraCssText: "border-radius:10px;box-shadow:0 10px 28px -14px rgba(0,0,0,.45);"
    };
  }

  function axisX(p, categories) {
    return {
      type: "category",
      data: categories,
      axisLine: { lineStyle: { color: p.line } },
      axisTick: { show: false },
      axisLabel: { color: p.muted, fontSize: 11, margin: 10 }
    };
  }

  function axisY(p, opts) {
    var o = opts || {};
    return {
      type: "value",
      name: o.name,
      nameGap: 14,
      nameTextStyle: { color: p.muted, fontSize: 10.5, align: "left" },
      min: o.min,
      max: o.max,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: p.muted, fontSize: 11, formatter: o.formatter },
      splitLine: { lineStyle: { color: p.line, type: "dashed" } }
    };
  }

  /* Volume (stacked bars) + pass rate (line on a second axis). */
  function hero(o) {
    var p = o.p;
    var series = o.stacks.map(function (s, i) {
      return {
        name: s.name,
        type: "bar",
        stack: "volume",
        barMaxWidth: 34,
        itemStyle: { color: o.colors[i % o.colors.length], borderRadius: [3, 3, 0, 0] },
        emphasis: { focus: "series" },
        data: s.data
      };
    });
    series.push({
      name: o.line.name,
      type: "line",
      yAxisIndex: 1,
      z: 10,
      smooth: 0.35,
      symbol: "circle",
      symbolSize: 7,
      lineStyle: { width: 2.4, color: p.ink },
      itemStyle: { color: p.ink, borderColor: p.surface, borderWidth: 2 },
      connectNulls: true,
      data: o.line.data,
      markLine: {
        silent: true,
        symbol: "none",
        label: { formatter: o.passMark + "% pass", color: p.muted, fontSize: 10, position: "insideStartTop" },
        lineStyle: { color: p.danger, type: "dashed", width: 1, opacity: 0.8 },
        data: [{ yAxis: o.passMark }]
      }
    });

    var opt = base(p);
    opt.color = o.colors;
    opt.grid = { left: 4, right: 6, top: 36, bottom: 4, containLabel: true };
    opt.tooltip = tip(p, "axis");
    opt.tooltip.axisPointer = { type: "shadow" };
    opt.legend = {
      top: 0, left: 0, itemWidth: 9, itemHeight: 9, icon: "roundRect",
      itemGap: 14, textStyle: { color: p.muted, fontSize: 11.5, fontFamily: FONT }
    };
    opt.xAxis = axisX(p, o.categories);
    if (o.categories.length > 8) {
      /* Long histories (the partner data spans 13 terms) need slanted labels. */
      opt.xAxis.axisLabel.interval = 0;
      opt.xAxis.axisLabel.rotate = 38;
      opt.xAxis.axisLabel.fontSize = 10;
    }
    opt.yAxis = [
      axisY(p, {}),
      axisY(p, { min: 0, max: 100, formatter: "{value}%" })
    ];
    opt.yAxis[1].splitLine = { show: false };
    opt.series = series;
    return opt;
  }

  /* 100% stacked bars: share of enrollments per grade band, per school. */
  function distribution(o) {
    var p = o.p;
    var colors = [p.danger, o.colors[1], o.colors[0], p.ok];
    var series = o.bands.map(function (band, i) {
      return {
        name: band,
        type: "bar",
        stack: "band",
        barMaxWidth: 54,
        itemStyle: { color: colors[i % colors.length] },
        emphasis: { focus: "series" },
        data: o.matrix.map(function (row) { return row[i]; })
      };
    });
    var opt = base(p);
    opt.grid = { left: 4, right: 8, top: 34, bottom: 4, containLabel: true };
    opt.tooltip = tip(p, "axis");
    opt.tooltip.valueFormatter = function (v) { return Number(v).toFixed(1) + "%"; };
    opt.legend = {
      top: 0, left: 0, itemWidth: 9, itemHeight: 9, icon: "roundRect",
      itemGap: 12, textStyle: { color: p.muted, fontSize: 11, fontFamily: FONT }
    };
    opt.xAxis = axisX(p, o.categories);
    opt.yAxis = axisY(p, { max: 100, formatter: "{value}%" });
    opt.series = series;
    return opt;
  }

  /* Exam grade against final grade, with the 70/30 weight funnel drawn in. */
  function scatter(o) {
    var p = o.p;
    var opt = base(p);
    opt.grid = { left: 4, right: 14, top: 26, bottom: 20, containLabel: true };
    opt.tooltip = tip(p, "item");
    opt.tooltip.formatter = function (d) {
      var v = d.value;
      return "<b>" + (d.seriesName) + "</b><br/>Exam: " + v[0] + "<br/>Final: " + v[1];
    };
    opt.xAxis = axisY(p, { name: "exam grade", min: 0, max: 100 });
    opt.xAxis.type = "value";
    opt.xAxis.nameLocation = "middle";
    opt.xAxis.nameGap = 26;
    opt.xAxis.splitLine = { lineStyle: { color: p.line, type: "dashed" } };
    opt.yAxis = axisY(p, { name: "final grade", min: 0, max: 100 });
    opt.series = o.groups.map(function (g, i) {
      return {
        name: g.name,
        type: "scatter",
        symbolSize: 6,
        large: true,
        largeThreshold: 3000,
        itemStyle: { color: g.color, opacity: 0.55 },
        emphasis: { itemStyle: { opacity: 1 } },
        data: g.points
      };
    });
    opt.series[0].markLine = {
      silent: true,
      symbol: "none",
      label: { color: p.muted, fontSize: 9.5, position: "insideEndTop" },
      lineStyle: { color: p.muted, type: "dashed", width: 1, opacity: 0.55 },
      data: [
        [{ coord: [o.passMark, o.passMark], label: { formatter: "equal" } }, { coord: [100, 100] }],
        [{ coord: [0, 0] }, { coord: [100, o.weight * 100], label: { formatter: "online 0" } }],
        [{ coord: [0, 100 - o.weight * 100] }, { coord: [100, 100], label: { formatter: "online 100" } }]
      ]
    };
    return opt;
  }
  /* Horizontal bar list - students per pathway step. */
  function funnel(o) {
    var p = o.p;
    var opt = base(p);
    opt.grid = { left: 4, right: 26, top: 16, bottom: 4, containLabel: true };
    opt.tooltip = tip(p, "item");
    opt.xAxis = axisY(p, { name: "students" });
    opt.yAxis = {
      type: "category",
      inverse: true,
      data: o.steps.map(function (s) { return s.name; }),
      axisLine: { lineStyle: { color: p.line } },
      axisTick: { show: false },
      axisLabel: { color: p.ink2, fontSize: 11 }
    };
    opt.series = [{
      type: "bar",
      barMaxWidth: 26,
      data: o.steps.map(function (s) { return s.value; }),
      itemStyle: {
        borderRadius: [0, 4, 4, 0],
        color: function (params) { return o.colors[params.dataIndex % o.colors.length]; }
      },
      label: {
        show: true, position: "right", color: p.ink2, fontSize: 11.5,
        formatter: function (d) { return d.value; }
      }
    }];
    return opt;
  }

  /* Pass rate by school x course. */
  function heatmap(o) {
    var p = o.p;
    var opt = base(p);
    opt.grid = { left: 6, right: 10, top: 14, bottom: 40, containLabel: true };
    opt.tooltip = tip(p, "item");
    opt.tooltip.formatter = function (d) {
      var v = d.value;
      return "<b>" + o.schools[v[0]] + "</b> \u00b7 " + o.courses[v[1]] +
        "<br/>Pass rate: " + v[2].toFixed(1) + "%" +
        "<br/>Enrollments: " + v[4] + "<br/>Avg final: " + v[3];
    };
    opt.xAxis = {
      type: "category", data: o.schools,
      axisLine: { lineStyle: { color: p.line } },
      axisTick: { show: false },
      axisLabel: { color: p.ink2, fontSize: 11 }
    };
    opt.yAxis = {
      type: "category", data: o.yLabels || o.courses,
      axisLine: { lineStyle: { color: p.line } },
      axisTick: { show: false },
      axisLabel: { color: p.ink2, fontSize: 11 }
    };
    opt.visualMap = {
      min: 0, max: 100, orient: "horizontal", left: "center", bottom: 0,
      itemWidth: 10, itemHeight: 66, calculable: false,
      text: ["100%", "0%"],
      textStyle: { color: p.muted, fontSize: 10 },
      inRange: { color: o.scale }
    };
    opt.series = [{
      type: "heatmap",
      data: o.data,
      label: {
        show: true, fontSize: 11, color: p.ink,
        formatter: function (d) { return d.value[2].toFixed(0) + "%"; }
      },
      itemStyle: { borderColor: p.surface, borderWidth: 2, borderRadius: 4 },
      emphasis: { itemStyle: { shadowBlur: 10, shadowColor: "rgba(0,0,0,.28)" } }
    }];
    return opt;
  }

  /* Grouped vertical bars of a percentage metric. */
  function grouped(o) {
    var p = o.p;
    var opt = base(p);
    opt.color = o.colors;
    opt.grid = { left: 4, right: 8, top: o.gridTop || 34, bottom: 4, containLabel: true };
    opt.tooltip = tip(p, "axis");
    opt.tooltip.axisPointer = { type: "shadow" };
    opt.tooltip.valueFormatter = function (v) {
      var value = v && typeof v === "object" && v.value !== undefined ? v.value : v;
      return value === null ? "\u2014" : Number(value).toFixed(1) + "%";
    };
    if (o.tooltipFormatter) opt.tooltip.formatter = o.tooltipFormatter;
    opt.legend = {
      top: 0, left: 0, itemWidth: 9, itemHeight: 9, icon: "roundRect",
      itemGap: 12, textStyle: { color: p.muted, fontSize: 11, fontFamily: FONT }
    };
    opt.xAxis = axisX(p, o.categories);
    opt.xAxis.axisLabel.interval = 0;
    if (o.categories.length > 5) {
      opt.xAxis.axisLabel.rotate = 28;
      opt.xAxis.axisLabel.fontSize = 10;
    }
    opt.yAxis = axisY(p, { max: o.yMax || 100, formatter: "{value}%" });
    opt.series = o.series.map(function (s, i) {
      return {
        name: s.name,
        type: "bar",
        barMaxWidth: 22,
        itemStyle: { color: o.colors[i % o.colors.length], borderRadius: [3, 3, 0, 0] },
        emphasis: { focus: "series" },
        label: o.labelFormatter ? {
          show: true, position: "top", color: p.ink2, fontSize: 9.5,
          lineHeight: 11, formatter: o.labelFormatter
        } : undefined,
        data: s.data
      };
    });
    return opt;
  }
  /* Horizontal bars for a single percentage metric. */
  function hbars(o) {
    var p = o.p;
    var opt = base(p);
    opt.grid = { left: 4, right: 42, top: 14, bottom: 4, containLabel: true };
    opt.tooltip = tip(p, "item");
    opt.tooltip.valueFormatter = function (v) { return Number(v).toFixed(1) + "%"; };
    if (o.tooltipFormatter) opt.tooltip.formatter = o.tooltipFormatter;
    opt.xAxis = axisY(p, { min: 0, max: 100, formatter: "{value}%" });
    opt.yAxis = {
      type: "category",
      inverse: true,
      data: o.labels,
      axisLine: { lineStyle: { color: p.line } },
      axisTick: { show: false },
      axisLabel: { color: p.ink2, fontSize: 11 }
    };
    var bar = {
      type: "bar",
      barMaxWidth: 20,
      data: o.values,
      itemStyle: {
        borderRadius: [0, 4, 4, 0],
        color: function (params) { return o.colors[params.dataIndex % o.colors.length]; }
      },
      label: {
        show: true, position: "right", color: p.ink2, fontSize: 11,
        formatter: o.labelFormatter || function (d) { return Number(d.value).toFixed(0) + "%"; }
      }
    };
    /* Optional reference line, used to compare programmes with the aggregate. */
    if (o.refValue !== undefined && o.refValue !== null) {
      bar.markLine = {
        silent: true,
        symbol: "none",
        lineStyle: { color: p.danger, type: "dashed", width: 1, opacity: 0.75 },
        label: {
          formatter: o.refLabel || "",
          color: p.muted, fontSize: 10, position: "insideEndTop"
        },
        data: [{ xAxis: o.refValue }]
      };
    }
    opt.series = [bar];
    return opt;
  }

  /* Horizontal bars for counts such as enrollment volume. */
  function countBars(o) {
    var p = o.p;
    var opt = base(p);
    opt.grid = { left: 4, right: 42, top: 14, bottom: 4, containLabel: true };
    opt.tooltip = tip(p, "item");
    opt.tooltip.formatter = o.tooltipFormatter || function (d) {
      return "<b>" + d.name + "</b><br/>" + Number(d.value).toLocaleString("en-GB") + " enrollments";
    };
    opt.xAxis = axisY(p, { min: 0, formatter: function (v) { return Number(v).toLocaleString("en-GB"); } });
    opt.yAxis = {
      type: "category",
      inverse: true,
      data: o.labels,
      axisLine: { lineStyle: { color: p.line } },
      axisTick: { show: false },
      axisLabel: { color: p.ink2, fontSize: 11 }
    };
    opt.series = [{
      type: "bar",
      barMaxWidth: 20,
      data: o.values,
      itemStyle: {
        borderRadius: [0, 4, 4, 0],
        color: function (params) { return o.colors[params.dataIndex % o.colors.length]; }
      },
      label: {
        show: true, position: "right", color: p.ink2, fontSize: 11,
        formatter: function (d) { return Number(d.value).toLocaleString("en-GB"); }
      }
    }];
    return opt;
  }

  /* Doughnut chart for a category's share of the current enrollment total. */
  function doughnut(o) {
    var p = o.p;
    var opt = base(p);
    opt.tooltip = tip(p, "item");
    opt.tooltip.formatter = function (params) {
      var label = params.data.fullName || params.name;
      return "<b>" + label + "</b><br/>" +
        Number(params.value).toLocaleString("en-GB") + " enrollments (" +
        Number(params.percent).toFixed(1) + "%)";
    };
    opt.title = {
      text: o.centerText,
      subtext: o.centerSubtext,
      left: "35%",
      top: "39%",
      textAlign: "center",
      textStyle: { color: p.ink, fontSize: 24, fontWeight: 700, fontFamily: FONT },
      subtextStyle: { color: p.muted, fontSize: 10, lineHeight: 14, fontFamily: FONT }
    };
    opt.legend = {
      type: "scroll",
      orient: "vertical",
      right: 4,
      top: 18,
      bottom: 14,
      icon: "circle",
      itemWidth: 9,
      itemHeight: 9,
      itemGap: 12,
      textStyle: { color: p.ink2, fontSize: 10.5, fontFamily: FONT },
      formatter: function (name) {
        var item = o.data.filter(function (d) { return d.name === name; })[0];
        return name + "  " + Number(item.value).toLocaleString("en-GB");
      }
    };
    opt.series = [{
      type: "pie",
      radius: ["48%", "70%"],
      center: ["35%", "50%"],
      avoidLabelOverlap: true,
      itemStyle: { borderColor: p.surface, borderWidth: 2, borderRadius: 3 },
      label: { show: false },
      emphasis: { scale: true, scaleSize: 7 },
      data: o.data.map(function (d, i) {
        return {
          name: d.name,
          value: d.value,
          fullName: d.fullName,
          itemStyle: { color: o.colors[i % o.colors.length] }
        };
      })
    }];
    return opt;
  }

  /* Before-and-after pass rates for each school’s two latest available terms. */
  function beforeAfter(o) {
    var p = o.p;
    var opt = base(p);
    opt.grid = { left: 4, right: 100, top: 42, bottom: 8, containLabel: true };
    opt.tooltip = tip(p, "item");
    opt.tooltip.formatter = function (params) { return params.data.tooltip; };
    opt.legend = {
      top: 0,
      left: 0,
      itemWidth: 9,
      itemHeight: 9,
      itemGap: 14,
      textStyle: { color: p.muted, fontSize: 11, fontFamily: FONT }
    };
    opt.xAxis = axisY(p, { min: 0, max: 100, formatter: "{value}%" });
    opt.yAxis = {
      type: "category",
      inverse: true,
      data: o.labels,
      axisLine: { lineStyle: { color: p.line } },
      axisTick: { show: false },
      axisLabel: { color: p.ink2, fontSize: 11 }
    };
    var lines = o.items.map(function (item, i) {
      return {
        type: "line",
        silent: true,
        showSymbol: false,
        lineStyle: { color: p.line, width: 3 },
        data: [[item.previous, i], [item.latest, i]]
      };
    });
    var previous = o.items.map(function (item, i) {
      return {
        value: [item.previous, i],
        tooltip: item.tooltip,
        label: item.previousLabel,
        itemStyle: { color: item.lowPrevious ? p.warn : p.muted }
      };
    });
    var latest = o.items.map(function (item, i) {
      return {
        value: [item.latest, i],
        tooltip: item.tooltip,
        label: item.latestLabel,
        itemStyle: { color: item.lowLatest ? p.warn : p.accent }
      };
    });
    lines.push({
      name: "Previous term",
      type: "scatter",
      symbolSize: 10,
      data: previous,
      label: {
        show: true,
        position: "left",
        distance: 7,
        color: p.ink2,
        fontSize: 9.5,
        formatter: function (d) { return d.data.label; }
      }
    });
    lines.push({
      name: "Latest term",
      type: "scatter",
      symbolSize: 10,
      data: latest,
      label: {
        show: true,
        position: "right",
        distance: 7,
        color: p.ink2,
        fontSize: 9.5,
        formatter: function (d) { return d.data.label; }
      }
    });
    opt.series = lines;
    return opt;
  }

  /* Diverging bars: a change in percentage points. */
  function diverging(o) {
    var p = o.p;
    var opt = base(p);
    opt.grid = { left: 4, right: 16, top: 20, bottom: 4, containLabel: true };
    opt.tooltip = tip(p, "item");
    opt.tooltip.formatter = o.tooltipFormatter || function (d) {
      var v = d.value;
      return "<b>" + d.name + "</b><br/>" + (v > 0 ? "+" : "") + Number(v).toFixed(1) + " pt";
    };
    opt.xAxis = axisY(p, { formatter: "{value}" });
    opt.yAxis = {
      type: "category",
      inverse: true,
      data: o.labels,
      axisLine: { lineStyle: { color: p.line } },
      axisTick: { show: false },
      axisLabel: { color: p.ink2, fontSize: 11 }
    };
    opt.series = [{
      type: "bar",
      barMaxWidth: 20,
      data: o.values,
      itemStyle: {
        borderRadius: 4,
        color: function (params) { return params.value >= 0 ? p.ok : p.danger; }
      },
      label: {
        show: true, color: p.ink2, fontSize: 11,
        position: function (params) { return params.value >= 0 ? "right" : "left"; },
        formatter: o.labelFormatter || function (d) {
          return (d.value > 0 ? "+" : "") + Number(d.value).toFixed(1);
        }
      }
    }];
    return opt;
  }

  /* Tiny trend line for KPI and school cards. */
  function spark(o) {
    var color = o.color;
    return {
      animation: false,
      grid: { left: 0, right: 0, top: 4, bottom: 2 },
      xAxis: {
        type: "category", show: false, boundaryGap: false,
        data: o.values.map(function (_, i) { return i; })
      },
      yAxis: {
        type: "value", show: false,
        min: function (v) { return Math.max(0, v.min * 0.85); },
        max: function (v) { return Math.min(100, v.max * 1.05 + 1); }
      },
      tooltip: { show: false },
      series: [{
        type: "line",
        data: o.values,
        smooth: 0.4,
        symbol: "none",
        lineStyle: { width: 1.7, color: color },
        areaStyle: {
          color: new window.echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: color + "4d" },
            { offset: 1, color: color + "00" }
          ])
        }
      }]
    };
  }

  return {
    hero: hero,
    distribution: distribution,
    scatter: scatter,
    funnel: funnel,
    heatmap: heatmap,
    grouped: grouped,
    hbars: hbars,
    countBars: countBars,
    doughnut: doughnut,
    beforeAfter: beforeAfter,
    diverging: diverging,
    spark: spark,
    tip: tip,
    axisY: axisY
  };
})();
