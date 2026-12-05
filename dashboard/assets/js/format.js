/* Formatting helpers and colour palettes shared by charts and DOM blocks. */
window.DF = (function () {
  "use strict";

  var PALETTES = {
    light: {
      ink: "#0e1b2a", ink2: "#3d5369", muted: "#6b8099",
      line: "#e4eaf0", surface: "#ffffff", soft: "#fafcfd",
      accent: "#0b4f6c", danger: "#c1443a", ok: "#2f8f5b", warn: "#b5820b",
      /* Okabe-Ito: distinguishable for the common forms of colour blindness */
      series: ["#0072b2", "#e69f00", "#009e73", "#cc79a7", "#56b4e9", "#d55e00"]
    },
    dark: {
      ink: "#e9f0f7", ink2: "#b4c4d5", muted: "#8b9eb2",
      line: "#1e2c3f", surface: "#101a29", soft: "#0d1725",
      accent: "#57b8d6", danger: "#f0765f", ok: "#5ac08a", warn: "#f0b93f",
      series: ["#56b4e9", "#f0b93f", "#4cc79a", "#e894c0", "#8fd0ee", "#f08b60"]
    }
  };

  var DASH = "\u2014";

  function palette(theme) {
    return PALETTES[theme] || PALETTES.light;
  }

  function colorAt(theme, i) {
    var s = palette(theme).series;
    return s[i % s.length];
  }

  function pct(x, d) {
    if (x === null || x === undefined || isNaN(x)) return DASH;
    return (x * 100).toFixed(d === undefined ? 0 : d) + "%";
  }

  function num(x, d) {
    if (x === null || x === undefined || isNaN(x)) return DASH;
    return Number(x).toFixed(d === undefined ? 1 : d);
  }

  function int(x) {
    if (x === null || x === undefined || isNaN(x)) return DASH;
    return Number(Math.round(x)).toLocaleString("en-GB");
  }

  function signedPct(x, d) {
    if (x === null || x === undefined || isNaN(x)) return DASH;
    var v = (x * 100).toFixed(d === undefined ? 1 : d);
    return (x > 0 ? "+" : "") + v + " pt";
  }

  function clickable(key, value, label) {
    var a = document.createElement("button");
    a.className = "field-reset";
    a.type = "button";
    a.textContent = label;
    a.addEventListener("click", function () { value(); });
    return a;
  }

  function escapeHtml(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function el(tag, className, text) {
    var n = document.createElement(tag);
    if (className) n.className = className;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  function bandClass(rate, good, mid) {
    if (rate === null || rate === undefined) return "";
    if (rate >= good) return "";
    if (rate >= mid) return "mid";
    return "low";
  }

  function today() {
    var d = new Date();
    var mm = String(d.getMonth() + 1);
    var dd = String(d.getDate());
    return d.getFullYear() + "-" + (mm.length < 2 ? "0" + mm : mm) + "-" + (dd.length < 2 ? "0" + dd : dd);
  }

  return {
    palette: palette,
    colorAt: colorAt,
    pct: pct,
    num: num,
    int: int,
    signedPct: signedPct,
    escapeHtml: escapeHtml,
    el: el,
    bandClass: bandClass,
    today: today,
    DASH: DASH
  };
})();
