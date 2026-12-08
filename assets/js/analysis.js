/* =========================================================
   Biostatistics — Unit I analysis modules
   Central Tendency · Dispersion · Coefficient of Variation
   · Standard Error. Students calculate every value by hand
   and submit for automated evaluation; wrong answers get a
   hint pointing at the likely mistake, and each submission
   reveals the formulae with a step-by-step breakdown.
   Works from raw observations or from the frequency
   distribution wherever that is mathematically applicable.
   ========================================================= */

(function () {
  'use strict';

  var STATE_KEY = 'bps.analysis.v1';
  var DATASET_KEY = 'bps.dataset.v1';

  var ANALYSIS_IDS = ['ct', 'disp', 'cv', 'sem'];
  var XBAR = 'x\u0304';   // x with combining macron

  /* ------------------------- Elements ---------------------- */

  var moduleButtons = Array.prototype.slice.call(document.querySelectorAll('[data-module]'));
  var freqModule = document.getElementById('freq-module');
  var panel = document.getElementById('analysis-panel');
  var fieldsEl = document.getElementById('an-fields');
  var submitBtn = document.getElementById('btn-an-submit');
  var feedbackEl = document.getElementById('an-feedback');
  var stepsEl = document.getElementById('an-steps');
  var formulaEl = document.getElementById('an-formula');
  var stepGroupsEl = document.getElementById('an-step-groups');
  var interpretationEl = document.getElementById('an-interpretation');
  var sourceNoteEl = document.getElementById('an-source-note');
  var sourceField = document.getElementById('an-source-field');
  var basisField = document.getElementById('an-basis-field');
  var sourceRadios = Array.prototype.slice.call(document.querySelectorAll('input[name="an-source"]'));
  var basisRadios = Array.prototype.slice.call(document.querySelectorAll('input[name="an-basis"]'));
  var clearBtn = document.getElementById('btn-clear-work');
  var utilMsg = document.getElementById('util-msg');

  var fieldLabels = {};   // key -> <label> element for the active module
  var builtFor = null;    // module id whose fields are in the DOM
  var clearTimer = null;
  var clearArmed = false;

  /* ------------------------ Helpers ------------------------ */

  function $(id) {
    return document.getElementById(id);
  }

  function readJSON(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      return false;
    }
  }

  function setBanner(el, text, kind) {
    if (!el) {
      return;
    }
    el.textContent = text || '';
    if (kind) {
      el.setAttribute('data-kind', kind);
    } else {
      el.removeAttribute('data-kind');
    }
    el.hidden = !text;
  }

  function esc(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Compact number formatting for the on-screen breakdowns
  function fmt(value) {
    if (value === null || value === undefined || !isFinite(value)) {
      return '\u2014';
    }
    if (Number.isInteger(value)) {
      return String(value);
    }
    return String(Number(value.toFixed(4)));
  }

  function fmtSeries(values) {
    var parts;
    if (values.length <= 16) {
      parts = values.map(fmt);
    } else {
      parts = values.slice(0, 10).map(fmt)
        .concat(['\u2026'], values.slice(-3).map(fmt));
    }
    return parts.join(', ');
  }

  /* ------------------- Module definitions ------------------ */

  var MODULE_META = {
    ct: {
      name: 'Central Tendency',
      intro: 'Find the arithmetic mean, median and mode of the dataset \u2014 from the raw ' +
        'observations or from your frequency distribution. Enter each value yourself; the ' +
        'formulae and working appear after you submit.'
    },
    disp: {
      name: 'Measures of Dispersion',
      intro: 'Calculate the minimum, maximum, range, variance and standard deviation. ' +
        'Choose the sample or population basis \u2014 the denominator changes accordingly, ' +
        'and so do the symbols (s versus \u03c3).'
    },
    cv: {
      name: 'Coefficient of Variation',
      intro: 'Express the standard deviation as a percentage of the mean. The CV compares ' +
        'relative variability between datasets measured in different units; an ' +
        'interpretation is shown after you submit.'
    },
    sem: {
      name: 'Standard Error',
      intro: 'How much would the sample mean vary from sample to sample? Calculate the ' +
        'standard error of the mean using the sample (s) or population (\u03c3) standard ' +
        'deviation and see how the two differ.'
    }
  };

  var MODULES = {
    ct: {
      basis: false,
      fields: [
        { key: 'mean', label: 'Arithmetic mean (' + XBAR + ')' },
        { key: 'median', label: 'Median' },
        { key: 'mode', label: 'Mode' }
      ]
    },
    disp: {
      basis: true,
      fields: [
        { key: 'min', label: 'Minimum (X\u2098\u1d62\u2099)' },
        { key: 'max', label: 'Maximum (X\u2098\u2090\u2093)' },
        { key: 'range', label: 'Range (R)' },
        { key: 'variance', label: 'Variance' },
        { key: 'sd', label: 'Standard deviation' }
      ]
    },
    cv: {
      basis: true,
      fields: [{ key: 'cv', label: 'Coefficient of variation CV (%)' }]
    },
    sem: {
      basis: true,
      fields: [{ key: 'sem', label: 'Standard error of the mean (SEM)' }]
    }
  };

  function labelFor(id, key, basis) {
    var pop = basis === 'population';
    if (id === 'disp' && key === 'variance') {
      return pop ? 'Variance (\u03c3\u00b2)' : 'Variance (s\u00b2)';
    }
    if (id === 'disp' && key === 'sd') {
      return pop ? 'Standard deviation (\u03c3)' : 'Standard deviation (s)';
    }
    if (id === 'sem' && key === 'sem') {
      return pop ? 'Standard error of the population mean' : 'Standard error of the mean (SEM)';
    }
    var def = MODULES[id];
    for (var i = 0; i < def.fields.length; i++) {
      if (def.fields[i].key === key) {
        return def.fields[i].label;
      }
    }
    return key;
  }

  /* ------------------------ Dataset ------------------------ */

  function getDataset() {
    var ds = readJSON(DATASET_KEY, null);
    if (!ds || !Array.isArray(ds.x)) {
      return null;
    }
    var values = ds.x.filter(function (value) {
      return value !== null && isFinite(value);
    });
    if (values.length === 0) {
      return null;
    }
    return {
      title: ds.title || 'Dataset',
      xName: ds.xName || 'X',
      values: values,
      paired: Array.isArray(ds.y) && ds.y.length > 0
    };
  }

  function getGrouped() {
    var api = window.BPS && window.BPS.frequency;
    var data = api ? api.getData() : null;
    if (!data || !data.rows || !data.rows.length || !data.frequencies) {
      return null;
    }
    var total = 0;
    for (var i = 0; i < data.frequencies.length; i++) {
      total += data.frequencies[i];
    }
    if (total <= 0) {
      return null;
    }
    return data;
  }

  function fingerprint(ds, source) {
    var sum = 0;
    for (var i = 0; i < ds.values.length; i++) {
      sum += ds.values[i];
    }
    var fp = ds.title + '|' + ds.values.length + '|' + ds.values[0] + '|' +
      ds.values[ds.values.length - 1] + '|' + Number(sum.toFixed(6));
    if (source === 'grouped') {
      var data = getGrouped();
      fp += data
        ? '|g:' + data.method + ':' + data.rows.map(function (row) {
            return row.lower + '-' + row.upper;
          }).join(',')
        : '|g:none';
    }
    return fp;
  }

  /* ---------------- Statistical contexts -------------------
     One context object per data source; every expected value,
     hint and breakdown is derived from it.
  ----------------------------------------------------------- */

  function rawContext(values) {
    var n = values.length;
    var sorted = values.slice().sort(function (a, b) { return a - b; });
    var sum = 0;
    var sumSq = 0;
    var i;
    for (i = 0; i < n; i++) {
      sum += values[i];
      sumSq += values[i] * values[i];
    }
    var mean = sum / n;
    var ss = sumSq - (sum * sum) / n;      // \u03a3(x \u2212 x\u0304)\u00b2
    if (ss < 0 && ss > -1e-9) {
      ss = 0;
    }

    var median = n % 2 === 1
      ? sorted[(n - 1) / 2]
      : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;

    var freqMap = {};
    for (i = 0; i < n; i++) {
      freqMap[sorted[i]] = (freqMap[sorted[i]] || 0) + 1;
    }
    var best = 0;
    Object.keys(freqMap).forEach(function (key) {
      if (freqMap[key] > best) {
        best = freqMap[key];
      }
    });
    var modes = Object.keys(freqMap)
      .filter(function (key) { return freqMap[key] === best; })
      .map(Number)
      .sort(function (a, b) { return a - b; });

    return {
      kind: 'raw',
      n: n,
      values: values,
      sorted: sorted,
      sum: sum,
      sumSq: sumSq,
      ss: ss,
      mean: mean,
      min: sorted[0],
      max: sorted[n - 1],
      range: sorted[n - 1] - sorted[0],
      median: median,
      freqMap: freqMap,
      bestFreq: best,
      modes: modes,
      mode: best > 1 && modes.length === 1 ? modes[0] : null,
      varSample: n > 1 ? ss / (n - 1) : null,
      varPop: ss / n,
      sdSample: n > 1 ? Math.sqrt(ss / (n - 1)) : null,
      sdPop: Math.sqrt(ss / n)
    };
  }

  function groupedContext() {
    var data = getGrouped();
    if (!data) {
      return null;
    }
    var rows = data.rows;
    var freqs = data.frequencies;
    var mids = data.midpoints;
    var labels = data.labels;
    var bounds = data.bounds;
    var len = rows.length;

    var N = 0;
    var sumFm = 0;
    var sumFm2 = 0;
    var i;
    for (i = 0; i < len; i++) {
      var fm = freqs[i] * mids[i];
      N += freqs[i];
      sumFm += fm;
      sumFm2 += fm * mids[i];
    }
    if (N <= 0) {
      return null;
    }
    var mean = sumFm / N;
    var ss = sumFm2 - (sumFm * sumFm) / N;
    if (ss < 0 && ss > -1e-9) {
      ss = 0;
    }

    // Median class: first class whose cumulative frequency reaches N/2
    var target = N / 2;
    var cum = 0;
    var medIdx = -1;
    var F = 0;
    for (i = 0; i < len; i++) {
      if (medIdx === -1 && freqs[i] > 0 && cum + freqs[i] >= target) {
        medIdx = i;
        F = cum;
      }
      cum += freqs[i];
    }
    var medianInfo = null;
    if (medIdx >= 0 && freqs[medIdx] > 0) {
      var medL = bounds[medIdx].low;
      var medH = bounds[medIdx].high - bounds[medIdx].low;
      medianInfo = {
        index: medIdx,
        label: labels[medIdx],
        L: medL,
        F: F,
        f: freqs[medIdx],
        h: medH,
        target: target,
        value: medL + ((target - F) / freqs[medIdx]) * medH
      };
    }

    // Modal class: unique maximum frequency
    var maxF = 0;
    var modalIdxs = [];
    for (i = 0; i < len; i++) {
      if (freqs[i] > maxF) {
        maxF = freqs[i];
        modalIdxs = [i];
      } else if (freqs[i] === maxF) {
        modalIdxs.push(i);
      }
    }
    var modal = null;
    if (modalIdxs.length === 1) {
      var mi = modalIdxs[0];
      var f1 = freqs[mi];
      var f0 = mi > 0 ? freqs[mi - 1] : 0;
      var f2 = mi < len - 1 ? freqs[mi + 1] : 0;
      var denom = 2 * f1 - f0 - f2;
      if (denom !== 0) {
        var moL = bounds[mi].low;
        var moH = bounds[mi].high - bounds[mi].low;
        modal = {
          index: mi,
          label: labels[mi],
          f1: f1, f0: f0, f2: f2,
          denom: denom,
          L: moL,
          h: moH,
          value: moL + ((f1 - f0) / denom) * moH
        };
      }
    }

    return {
      kind: 'grouped',
      rows: rows,
      freqs: freqs,
      mids: mids,
      labels: labels,
      bounds: bounds,
      N: N,
      sumFm: sumFm,
      sumFm2: sumFm2,
      ss: ss,
      mean: mean,
      min: rows[0].lower,
      max: rows[len - 1].upper,
      range: rows[len - 1].upper - rows[0].lower,
      medianValue: medianInfo ? medianInfo.value : null,
      medianInfo: medianInfo,
      maxF: maxF,
      modalIdxs: modalIdxs,
      modal: modal,
      varSample: N > 1 ? ss / (N - 1) : null,
      varPop: ss / N,
      sdSample: N > 1 ? Math.sqrt(ss / (N - 1)) : null,
      sdPop: Math.sqrt(ss / N)
    };
  }

  function nOf(ctx) {
    return ctx.kind === 'raw' ? ctx.n : ctx.N;
  }

  function sdOf(ctx, basis) {
    return basis === 'population' ? ctx.sdPop : ctx.sdSample;
  }

  function varOf(ctx, basis) {
    return basis === 'population' ? ctx.varPop : ctx.varSample;
  }

  /* ------------------ Expected values ---------------------- */

  function expectedFor(id, basis, ctx) {
    var out = {};
    var n = nOf(ctx);
    var sd = sdOf(ctx, basis);

    if (id === 'ct') {
      out.mean = ctx.mean;
      out.median = ctx.kind === 'raw' ? ctx.median : ctx.medianValue;
      out.mode = ctx.kind === 'raw' ? ctx.mode : (ctx.modal ? ctx.modal.value : null);
    } else if (id === 'disp') {
      out.min = ctx.min;
      out.max = ctx.max;
      out.range = ctx.range;
      out.variance = varOf(ctx, basis);
      out.sd = sd;
    } else if (id === 'cv') {
      out.cv = (sd !== null && ctx.mean > 0) ? (sd / ctx.mean) * 100 : null;
    } else if (id === 'sem') {
      out.sem = sd !== null && n > 0 ? sd / Math.sqrt(n) : null;
    }
    return out;
  }

  function notGradableReason(id, key, source, basis, ctx) {
    if (id === 'ct' && key === 'mode') {
      if (source === 'raw') {
        if (!ctx.modes.length || ctx.bestFreq < 2) {
          return 'No value repeats in the data, so there is no mode to enter.';
        }
        return 'Bimodal \u2014 ' + ctx.modes.map(fmt).join(' and ') +
          ' both occur ' + ctx.bestFreq + ' times, so there is no single mode.';
      }
      if (ctx.modalIdxs.length > 1) {
        return 'Two or more classes share the highest frequency \u2014 there is no unique mode.';
      }
      return 'The grouping formula has a zero denominator for this table \u2014 there is no unique mode.';
    }
    if (id === 'ct' && key === 'median' && source === 'grouped' && !ctx.medianInfo) {
      return 'The median class could not be identified from this table.';
    }
    if (id === 'disp' && (key === 'variance' || key === 'sd') &&
        basis === 'sample' && nOf(ctx) < 2) {
      return 'Sample variance needs at least two observations.';
    }
    if (id === 'cv' && key === 'cv') {
      if (sdOf(ctx, basis) === null) {
        return 'CV needs the standard deviation, which requires at least two observations.';
      }
      if (!(ctx.mean > 0)) {
        return 'CV is not defined when the mean is zero or negative.';
      }
    }
    if (id === 'sem' && key === 'sem' && sdOf(ctx, basis) === null) {
      return 'The standard error needs at least two observations.';
    }
    return 'This value cannot be calculated from the current data.';
  }

  /* ----------------------- Formulae ------------------------ */

  function formulaHtml(id, source, basis) {
    var pop = basis === 'population';
    var lines = [];

    function line(name, html) {
      lines.push('<p><span class="formula-name">' + name + '</span>' + html + '</p>');
    }

    if (id === 'ct') {
      if (source === 'raw') {
        line('Mean', XBAR + ' = \u03a3X \u00f7 n');
        line('Median', 'middle value of the ordered data \u2014 average of the two middle ' +
          'values when n is even');
        line('Mode', 'the value with the highest frequency');
      } else {
        line('Mean', XBAR + ' = \u03a3fm \u00f7 N');
        line('Median', 'L + [ (N\u00f72 \u2212 F) \u00f7 f ] \u00d7 h');
        line('Mode', 'L + [ (f\u2081 \u2212 f\u2080) \u00f7 (2f\u2081 \u2212 f\u2080 \u2212 f\u2082) ] \u00d7 h');
        lines.push('<p class="hint">L = lower boundary of the median/modal class, ' +
          'F = cumulative frequency before it, f = its frequency, ' +
          'f\u2080/f\u2082 = frequencies of the neighbouring classes, ' +
          'h = class width, N = \u03a3f.</p>');
      }
    } else if (id === 'disp') {
      line('Range', 'R = X\u2098\u2090\u2093 \u2212 X\u2098\u1d62\u2099');
      if (source === 'raw') {
        if (pop) {
          line('Variance', '\u03c3\u00b2 = \u03a3(X \u2212 ' + XBAR + ')\u00b2 \u00f7 n');
          line('Std. deviation', '\u03c3 = \u221a\u03c3\u00b2');
        } else {
          line('Variance', 's\u00b2 = \u03a3(X \u2212 ' + XBAR + ')\u00b2 \u00f7 (n \u2212 1)');
          line('Std. deviation', 's = \u221as\u00b2');
        }
      } else {
        if (pop) {
          line('Variance', '\u03c3\u00b2 = [ \u03a3fm\u00b2 \u2212 (\u03a3fm)\u00b2 \u00f7 N ] \u00f7 N');
          line('Std. deviation', '\u03c3 = \u221a\u03c3\u00b2');
        } else {
          line('Variance', 's\u00b2 = [ \u03a3fm\u00b2 \u2212 (\u03a3fm)\u00b2 \u00f7 N ] \u00f7 (N \u2212 1)');
          line('Std. deviation', 's = \u221as\u00b2');
        }
        lines.push('<p class="hint">Grouped range \u2248 highest upper limit \u2212 lowest ' +
          'lower limit (class limits, not exact values).</p>');
      }
    } else if (id === 'cv') {
      line('CV', 'CV = (' + (pop ? '\u03c3' : 's') + ' \u00f7 ' + XBAR + ') \u00d7 100');
      lines.push('<p class="hint">Uses the ' + (pop ? 'population' : 'sample') +
        ' standard deviation selected above; result is a percentage.</p>');
    } else if (id === 'sem') {
      if (pop) {
        line('Std. error', 'SE = \u03c3 \u00f7 \u221an   (\u03c3 known \u2014 population mean)');
      } else {
        line('Std. error', 'SEM = s \u00f7 \u221an');
      }
      lines.push('<p class="hint">n = number of observations (N = total frequency for ' +
        'grouped data).</p>');
    }
    return lines.join('');
  }

  /* ------------------ Step-by-step breakdowns -------------- */

  function group(title, lines) {
    return { title: title, lines: lines };
  }

  function classLines(ctx, withSq) {
    var lines = [];
    var limit = Math.min(ctx.rows.length, 14);
    for (var i = 0; i < limit; i++) {
      var fm = ctx.freqs[i] * ctx.mids[i];
      var line = esc(ctx.labels[i]) + ': f = ' + ctx.freqs[i] + ', m = ' + fmt(ctx.mids[i]) +
        ' \u2192 fm = ' + fmt(fm);
      if (withSq) {
        line += ', fm\u00b2 = ' + fmt(fm * ctx.mids[i]);
      }
      lines.push(line);
    }
    if (ctx.rows.length > limit) {
      lines.push('\u2026 ' + ctx.rows.length + ' classes in total.');
    }
    return lines;
  }

  function cumList(ctx) {
    var cum = 0;
    var parts = [];
    for (var i = 0; i < ctx.freqs.length; i++) {
      cum += ctx.freqs[i];
      parts.push(String(cum));
    }
    return parts.join(', ');
  }

  function freqSummary(ctx) {
    var keys = Object.keys(ctx.freqMap).map(Number).sort(function (a, b) { return a - b; });
    var parts = keys.slice(0, 16).map(function (key) {
      return fmt(key) + ' (\u00d7' + ctx.freqMap[key] + ')';
    });
    if (keys.length > 16) {
      parts.push('\u2026');
    }
    return parts.join(', ');
  }

  function stepsCt(source, ctx) {
    var groups = [];

    if (source === 'raw') {
      var n = ctx.n;
      groups.push(group('Arithmetic mean', [
        'Count the observations: n = ' + n + '.',
        'Add them: \u03a3X = ' + fmtSeries(ctx.sorted) + ' = ' + fmt(ctx.sum) + '.',
        XBAR + ' = \u03a3X \u00f7 n = ' + fmt(ctx.sum) + ' \u00f7 ' + n + ' = ' + fmt(ctx.mean) + '.'
      ]));

      var medianLines = ['Order the data: ' + fmtSeries(ctx.sorted) + '.'];
      if (n % 2 === 1) {
        medianLines.push('n = ' + n + ' is odd \u2192 median = the middle value at position (n + 1) \u00f7 2.');
        medianLines.push('Median = ' + fmt(ctx.median) + '.');
      } else {
        var a = ctx.sorted[n / 2 - 1];
        var b = ctx.sorted[n / 2];
        medianLines.push('n = ' + n + ' is even \u2192 median = average of the values at positions ' +
          (n / 2) + ' and ' + (n / 2 + 1) + '.');
        medianLines.push('Median = (' + fmt(a) + ' + ' + fmt(b) + ') \u00f7 2 = ' + fmt(ctx.median) + '.');
      }
      groups.push(group('Median', medianLines));

      var modeLines = ['Frequencies: ' + freqSummary(ctx) + '.'];
      if (ctx.bestFreq < 2) {
        modeLines.push('Every value occurs once \u2014 there is no mode.');
      } else if (ctx.modes.length > 1) {
        modeLines.push(ctx.modes.map(fmt).join(' and ') + ' both occur ' + ctx.bestFreq +
          ' times \u2014 no single mode.');
      } else {
        modeLines.push(fmt(ctx.mode) + ' occurs most often (' + ctx.bestFreq +
          ' times) \u2192 Mode = ' + fmt(ctx.mode) + '.');
      }
      groups.push(group('Mode', modeLines));
      return groups;
    }

    // Grouped
    groups.push(group('Arithmetic mean', classLines(ctx, false).concat([
      'Total frequency: N = \u03a3f = ' + fmt(ctx.N) + '.',
      '\u03a3fm = ' + fmt(ctx.sumFm) + '.',
      XBAR + ' = \u03a3fm \u00f7 N = ' + fmt(ctx.sumFm) + ' \u00f7 ' + fmt(ctx.N) + ' = ' + fmt(ctx.mean) + '.'
    ])));

    if (ctx.medianInfo) {
      var mi = ctx.medianInfo;
      groups.push(group('Median', [
        'Cumulative frequencies: ' + cumList(ctx) + '.',
        'N \u00f7 2 = ' + fmt(mi.target) + ' \u2192 median class = ' + esc(mi.label) +
          ' (first class whose cumulative frequency reaches ' + fmt(mi.target) + ').',
        'L = ' + fmt(mi.L) + ' (lower boundary), F = ' + fmt(mi.F) + ', f = ' + mi.f +
          ', h = ' + fmt(mi.h) + '.',
        'Median = L + [(N\u00f72 \u2212 F) \u00f7 f] \u00d7 h = ' + fmt(mi.L) + ' + [(' +
          fmt(mi.target) + ' \u2212 ' + fmt(mi.F) + ') \u00f7 ' + mi.f + '] \u00d7 ' +
          fmt(mi.h) + ' = ' + fmt(mi.value) + '.'
      ]));
    } else {
      groups.push(group('Median', ['The median class could not be identified from this table.']));
    }

    if (ctx.modal) {
      var mo = ctx.modal;
      groups.push(group('Mode', [
        'Highest frequency = ' + ctx.maxF + ' in class ' + esc(mo.label) + '.',
        'f\u2081 = ' + mo.f1 + ', f\u2080 = ' + mo.f0 + ', f\u2082 = ' + mo.f2 +
          ', L = ' + fmt(mo.L) + ', h = ' + fmt(mo.h) + '.',
        'Mode = L + [(f\u2081 \u2212 f\u2080) \u00f7 (2f\u2081 \u2212 f\u2080 \u2212 f\u2082)] \u00d7 h = ' +
          fmt(mo.L) + ' + [(' + mo.f1 + ' \u2212 ' + mo.f0 + ') \u00f7 ' + mo.denom + '] \u00d7 ' +
          fmt(mo.h) + ' = ' + fmt(mo.value) + '.'
      ]));
    } else if (ctx.modalIdxs.length > 1) {
      groups.push(group('Mode', [
        'Classes ' + ctx.modalIdxs.map(function (i) { return esc(ctx.labels[i]); }).join(' and ') +
          ' share the highest frequency (' + ctx.maxF + ') \u2014 no unique mode.'
      ]));
    } else {
      groups.push(group('Mode', [
        'The grouping formula has a zero denominator \u2014 no unique mode.'
      ]));
    }
    return groups;
  }

  function stepsDisp(source, basis, ctx) {
    var pop = basis === 'population';
    var sd = sdOf(ctx, basis);
    var variance = varOf(ctx, basis);
    var groups = [];

    if (source === 'raw') {
      groups.push(group('Minimum', [
        'Order the data: ' + fmtSeries(ctx.sorted) + '.',
        'Smallest observation \u2192 Minimum = ' + fmt(ctx.min) + '.'
      ]));
      groups.push(group('Maximum', [
        'Largest observation \u2192 Maximum = ' + fmt(ctx.max) + '.'
      ]));
    } else {
      groups.push(group('Minimum', [
        'Lowest class: ' + esc(ctx.labels[0]) + ' \u2192 Minimum = lowest lower limit = ' +
          fmt(ctx.min) + '.'
      ]));
      groups.push(group('Maximum', [
        'Highest class: ' + esc(ctx.labels[ctx.labels.length - 1]) +
          ' \u2192 Maximum = highest upper limit = ' + fmt(ctx.max) + '.'
      ]));
    }

    var rangeLines;
    if (source === 'raw') {
      rangeLines = ['R = X\u2098\u2090\u2093 \u2212 X\u2098\u1d62\u2099 = ' + fmt(ctx.max) + ' \u2212 ' +
        fmt(ctx.min) + ' = ' + fmt(ctx.range) + '.'];
    } else {
      rangeLines = ['R \u2248 ' + fmt(ctx.max) + ' \u2212 ' + fmt(ctx.min) + ' = ' + fmt(ctx.range) +
        ' (from the class limits \u2014 approximate for grouped data).'];
    }
    groups.push(group('Range', rangeLines));

    var n = nOf(ctx);
    var varLines;
    if (source === 'raw') {
      var sqTerms = ctx.sorted.slice(0, 5).map(function (v) { return fmt(v) + '\u00b2'; }).join(' + ');
      if (ctx.sorted.length > 5) {
        sqTerms += ' + \u2026 + ' + fmt(ctx.max) + '\u00b2';
      }
      varLines = [
        'Mean: ' + XBAR + ' = ' + fmt(ctx.mean) + '.',
        '\u03a3X\u00b2 = ' + sqTerms + ' = ' + fmt(ctx.sumSq) + '.',
        '\u03a3X\u00b2 \u2212 (\u03a3X)\u00b2 \u00f7 n = ' + fmt(ctx.sumSq) + ' \u2212 ' +
          fmt(ctx.sum * ctx.sum) + ' \u00f7 ' + n + ' = ' + fmt(ctx.ss) + '.',
        pop
          ? '\u03c3\u00b2 = ' + fmt(ctx.ss) + ' \u00f7 n = ' + fmt(ctx.ss) + ' \u00f7 ' + n +
              ' = ' + fmt(variance) + '.'
          : 's\u00b2 = ' + fmt(ctx.ss) + ' \u00f7 (n \u2212 1) = ' + fmt(ctx.ss) + ' \u00f7 ' +
              (n - 1) + ' = ' + fmt(variance) + '.'
      ];
    } else {
      varLines = classLines(ctx, true).concat([
        'N = \u03a3f = ' + fmt(ctx.N) + ', \u03a3fm = ' + fmt(ctx.sumFm) +
          ', \u03a3fm\u00b2 = ' + fmt(ctx.sumFm2) + '.',
        '\u03a3fm\u00b2 \u2212 (\u03a3fm)\u00b2 \u00f7 N = ' + fmt(ctx.sumFm2) + ' \u2212 ' +
          fmt(ctx.sumFm * ctx.sumFm) + ' \u00f7 ' + fmt(ctx.N) + ' = ' + fmt(ctx.ss) + '.',
        pop
          ? '\u03c3\u00b2 = ' + fmt(ctx.ss) + ' \u00f7 N = ' + fmt(ctx.ss) + ' \u00f7 ' +
              fmt(ctx.N) + ' = ' + fmt(variance) + '.'
          : 's\u00b2 = ' + fmt(ctx.ss) + ' \u00f7 (N \u2212 1) = ' + fmt(ctx.ss) + ' \u00f7 ' +
              (ctx.N - 1) + ' = ' + fmt(variance) + '.'
      ]);
    }
    groups.push(group('Variance', varLines));

    groups.push(group('Standard deviation', [
      pop
        ? '\u03c3 = \u221a\u03c3\u00b2 = \u221a' + fmt(variance) + ' = ' + fmt(sd) + '.'
        : 's = \u221as\u00b2 = \u221a' + fmt(variance) + ' = ' + fmt(sd) + '.'
    ]));
    return groups;
  }

  function stepsCv(source, basis, ctx) {
    var pop = basis === 'population';
    var sd = sdOf(ctx, basis);
    var cv = ctx.mean > 0 ? (sd / ctx.mean) * 100 : null;
    var lines;
    if (source === 'raw') {
      lines = [
        'Mean: ' + XBAR + ' = ' + fmt(ctx.mean) + '.',
        'Standard deviation (' + (pop ? 'population' : 'sample') + '): ' +
          (pop ? '\u03c3' : 's') + ' = ' + fmt(sd) + '.'
      ];
    } else {
      lines = [
        'Mean: ' + XBAR + ' = \u03a3fm \u00f7 N = ' + fmt(ctx.sumFm) + ' \u00f7 ' +
          fmt(ctx.N) + ' = ' + fmt(ctx.mean) + '.',
        'Standard deviation (' + (pop ? 'population' : 'sample') + '): ' +
          (pop ? '\u03c3' : 's') + ' = ' + fmt(sd) + '.'
      ];
    }
    lines.push(cv === null
      ? 'CV is not defined when the mean is zero or negative.'
      : 'CV = (' + (pop ? '\u03c3' : 's') + ' \u00f7 ' + XBAR + ') \u00d7 100 = (' +
          fmt(sd) + ' \u00f7 ' + fmt(ctx.mean) + ') \u00d7 100 = ' + fmt(cv) + '%.');
    return [group('Coefficient of variation', lines)];
  }

  function stepsSem(source, basis, ctx) {
    var pop = basis === 'population';
    var sd = sdOf(ctx, basis);
    var n = nOf(ctx);
    var sem = sd / Math.sqrt(n);
    var lines = [
      source === 'raw'
        ? 'Observations: n = ' + n + '.'
        : 'Total frequency: N = ' + fmt(ctx.N) + '.',
      'Standard deviation (' + (pop ? 'population' : 'sample') + '): ' +
        (pop ? '\u03c3' : 's') + ' = ' + fmt(sd) + '.',
      '\u221a' + (source === 'raw' ? 'n' : 'N') + ' = \u221a' + fmt(n) + ' = ' +
        fmt(Math.sqrt(n)) + '.',
      pop
        ? 'SE = \u03c3 \u00f7 \u221an = ' + fmt(sd) + ' \u00f7 ' + fmt(Math.sqrt(n)) + ' = ' + fmt(sem) + '.'
        : 'SEM = s \u00f7 \u221an = ' + fmt(sd) + ' \u00f7 ' + fmt(Math.sqrt(n)) + ' = ' + fmt(sem) + '.'
    ];
    return [group('Standard error', lines)];
  }

  function stepsFor(id, source, basis, ctx) {
    if (id === 'ct') {
      return stepsCt(source, ctx);
    }
    if (id === 'disp') {
      return stepsDisp(source, basis, ctx);
    }
    if (id === 'cv') {
      return stepsCv(source, basis, ctx);
    }
    if (id === 'sem') {
      return stepsSem(source, basis, ctx);
    }
    return [];
  }

  function stepsHtml(id, source, basis, ctx) {
    return stepsFor(id, source, basis, ctx).map(function (g) {
      var items = g.lines.map(function (line, index) {
        var cls = index === g.lines.length - 1 ? ' class="step-final"' : '';
        return '<li' + cls + '>' + line + '</li>';
      }).join('');
      return '<div class="step-group"><h5>' + esc(g.title) + '</h5><ol>' + items + '</ol></div>';
    }).join('');
  }

  /* -------------------- Interpretation --------------------- */

  function interpretationFor(id, source, basis, ctx) {
    if (id === 'cv') {
      var sd = sdOf(ctx, basis);
      if (sd === null || !(ctx.mean > 0)) {
        return null;
      }
      var cv = (sd / ctx.mean) * 100;
      var level = cv < 10 ? 'low' : (cv <= 30 ? 'moderate' : 'high');
      var detail = level === 'high'
        ? 'The standard deviation is large compared with the mean \u2014 the data are widely spread around it.'
        : (level === 'low'
            ? 'The standard deviation is small compared with the mean \u2014 the data cluster closely around it.'
            : 'There is a noticeable but not extreme spread around the mean.');
      return 'CV = ' + fmt(cv) + '% \u2192 ' + level + ' relative variability. ' +
        'Rule of thumb: below 10% = low, 10\u201330% = moderate, above 30% = high. ' + detail;
    }
    if (id === 'sem') {
      var s = sdOf(ctx, basis);
      if (s === null) {
        return null;
      }
      var sem = s / Math.sqrt(nOf(ctx));
      return 'SEM = ' + fmt(sem) + ' \u2192 across repeated samples the sample mean would ' +
        'typically sit within about \u00b1' + fmt(sem) + ' of the true mean. ' +
        (basis === 'population'
          ? 'Population basis: \u03c3 is treated as known, so SE = \u03c3 \u00f7 \u221an.'
          : 'Sample basis: s estimates \u03c3, so SEM = s \u00f7 \u221an.');
    }
    return null;
  }

  /* ------------- Hints for common mistakes ----------------- */

  function alternativesFor(id, source, basis, ctx) {
    var out = {};
    var ds = getDataset();
    var cross = ds ? (source === 'raw' ? groupedContext() : rawContext(ds.values)) : null;
    var sd = sdOf(ctx, basis);
    var variance = varOf(ctx, basis);
    var otherBasis = basis === 'population' ? 'sample' : 'population';
    var sdOther = sdOf(ctx, otherBasis);
    var mean = ctx.mean;

    function push(key, value, msg) {
      if (value === null || value === undefined || !isFinite(value)) {
        return;
      }
      if (!out[key]) {
        out[key] = [];
      }
      out[key].push({ value: value, msg: msg });
    }

    // Answers taken from the other data source
    if (cross) {
      var crossExp = expectedFor(id, basis, cross);
      var crossMsg = source === 'raw'
        ? 'That is the frequency-distribution answer \u2014 this exercise is set to the raw observations.'
        : 'That is the raw-observation answer \u2014 this exercise is set to the frequency distribution.';
      Object.keys(crossExp).forEach(function (key) {
        push(key, crossExp[key], crossMsg);
      });
    }

    if (id === 'ct') {
      if (source === 'raw') {
        push('mean', ctx.sum, 'You entered the total \u03a3X \u2014 divide it by n to get the mean.');
        push('mean', ctx.median, 'That is the median \u2014 the mean is \u03a3X \u00f7 n.');
        push('median', ctx.mean, 'That is the mean \u2014 the median is the middle value of the ordered data.');
        if (ctx.n % 2 === 0) {
          push('median', ctx.sorted[ctx.n / 2 - 1],
            'n is even \u2014 the median is the average of the two middle values, not the lower one.');
          push('median', ctx.sorted[ctx.n / 2],
            'n is even \u2014 the median is the average of the two middle values, not the upper one.');
        }
        push('mode', ctx.mean, 'That is the mean \u2014 the mode is the most frequent value.');
        push('mode', ctx.median, 'That is the median \u2014 the mode is the most frequent value.');
      } else {
        push('mean', ctx.sumFm / ctx.rows.length,
          'You divided by the number of classes \u2014 a grouped mean divides by the total frequency N = \u03a3f.');
        if (ctx.medianInfo) {
          var mi = ctx.medianInfo;
          push('median', ((mi.target - mi.F) / mi.f) * mi.h,
            'You omitted L, the lower boundary of the median class \u2014 add it back to the result.');
          push('median', mi.L + ((((ctx.N + 1) / 2) - mi.F) / mi.f) * mi.h,
            'The grouped median uses the position N \u00f7 2, not (N + 1) \u00f7 2.');
        }
        if (ctx.modal) {
          var mo = ctx.modal;
          push('mode', ctx.mids[mo.index],
            'The mode is not the midpoint of the modal class \u2014 apply L + [(f\u2081 \u2212 f\u2080) \u00f7 (2f\u2081 \u2212 f\u2080 \u2212 f\u2082)] \u00d7 h.');
          push('mode', ((mo.f1 - mo.f0) / mo.denom) * mo.h,
            'You omitted L, the lower boundary of the modal class \u2014 add it back to the result.');
        }
        push('median', mean, 'That is the mean \u2014 the median comes from the N \u00f7 2 position.');
        push('mode', mean, 'That is the mean \u2014 the mode comes from the grouping formula.');
      }
    } else if (id === 'disp') {
      if (source === 'raw') {
        push('range', ctx.range + 1,
          'Range = X\u2098\u2090\u2093 \u2212 X\u2098\u1d62\u2099 \u2014 you added 1 (that adjustment is for counting whole-number intervals, not the range).');
      }
      push('variance', sd, 'That is the standard deviation \u2014 the variance is its square.');
      push('sd', variance, 'That is the variance \u2014 the standard deviation is its square root.');
      if (basis === 'sample') {
        push('variance', ctx.varPop,
          'You divided by n \u2014 that gives the population variance. A sample variance divides by n \u2212 1.');
        push('sd', ctx.sdPop,
          'That uses \u00f7 n (population formula) \u2014 a sample standard deviation divides by n \u2212 1.');
      } else {
        push('variance', ctx.varSample,
          'You divided by n \u2212 1 \u2014 that gives the sample variance. A population variance divides by n.');
        push('sd', ctx.sdSample,
          'That uses \u00f7 (n \u2212 1) (sample formula) \u2014 a population standard deviation divides by n.');
      }
    } else if (id === 'cv') {
      if (sd !== null && mean > 0) {
        push('cv', (mean / sd) * 100,
          'CV = (SD \u00f7 mean) \u00d7 100 \u2014 you inverted the ratio.');
        push('cv', sd / mean,
          'CV is a percentage \u2014 multiply the ratio by 100.');
        push('cv', (variance / mean) * 100,
          'You used the variance \u2014 CV uses the standard deviation.');
        if (sdOther !== null) {
          push('cv', (sdOther / mean) * 100,
            basis === 'sample'
              ? 'That CV uses the population SD (\u00f7 n) \u2014 this exercise is set to the sample SD (\u00f7 n \u2212 1).'
              : 'That CV uses the sample SD (\u00f7 n \u2212 1) \u2014 this exercise is set to the population SD (\u00f7 n).');
        }
      }
    } else if (id === 'sem') {
      var n = nOf(ctx);
      if (sd !== null) {
        push('sem', sd / n, 'Divide by \u221an, not by n.');
        push('sem', sd, 'That is the standard deviation itself \u2014 divide it by \u221an.');
        if (n > 1) {
          push('sem', sd / Math.sqrt(n - 1),
            'The standard error uses \u221an, not \u221a(n \u2212 1).');
        }
        if (sdOther !== null) {
          push('sem', sdOther / Math.sqrt(n),
            basis === 'sample'
              ? 'That uses the population SD (\u03c3) \u2014 this exercise is set to the sample SD (s).'
              : 'That uses the sample SD (s) \u2014 this exercise is set to the population SD (\u03c3).');
        }
      }
    }
    return out;
  }

  function matchHint(value, alternatives) {
    if (!alternatives) {
      return null;
    }
    for (var i = 0; i < alternatives.length; i++) {
      var alt = alternatives[i];
      if (alt.value !== null && isFinite(alt.value) && closeEnough(value, alt.value)) {
        return alt.msg;
      }
    }
    return null;
  }

  function genericHint(id, key, source) {
    if (id === 'ct' && key === 'mean') {
      return source === 'raw'
        ? 'Check: mean = \u03a3X \u00f7 n.'
        : 'Check: mean = \u03a3fm \u00f7 N.';
    }
    if (id === 'ct' && key === 'median') {
      return source === 'raw'
        ? 'Check the middle position in the ordered data (average the two middle values when n is even).'
        : 'Check: median = L + [(N\u00f72 \u2212 F) \u00f7 f] \u00d7 h using the median class.';
    }
    if (id === 'ct' && key === 'mode') {
      return source === 'raw'
        ? 'Check which value occurs most often.'
        : 'Check: mode = L + [(f\u2081 \u2212 f\u2080) \u00f7 (2f\u2081 \u2212 f\u2080 \u2212 f\u2082)] \u00d7 h using the modal class.';
    }
    if (id === 'disp' && key === 'min') {
      return 'Check the smallest value in the data.';
    }
    if (id === 'disp' && key === 'max') {
      return 'Check the largest value in the data.';
    }
    if (id === 'disp' && key === 'range') {
      return 'Range = maximum \u2212 minimum.';
    }
    if (id === 'disp' && key === 'variance') {
      return 'Check the denominator: n \u2212 1 for a sample, n for a population. Variance = (standard deviation)\u00b2.';
    }
    if (id === 'disp' && key === 'sd') {
      return 'Standard deviation = \u221avariance; divide by n \u2212 1 for a sample, n for a population.';
    }
    if (id === 'cv') {
      return 'CV = (standard deviation \u00f7 mean) \u00d7 100.';
    }
    if (id === 'sem') {
      return 'Standard error = standard deviation \u00f7 \u221an.';
    }
    return 'Recheck your working against the formula shown below.';
  }

  /* ------------------------ Grading ------------------------ */

  // Forgiving of rounding (about 0.4% or half a hundredth, whichever
  // is larger) but strict enough to separate n from n-1, sum from
  // mean, SD from variance, and s from sigma.
  function closeEnough(entered, expected) {
    if (!isFinite(entered) || !isFinite(expected)) {
      return false;
    }
    if (entered === expected) {
      return true;
    }
    return Math.abs(entered - expected) <= Math.max(0.005, Math.abs(expected) * 0.004);
  }

  /* ------------------------- State ------------------------- */

  function freshModuleState() {
    return {
      source: 'raw',
      basis: 'sample',
      answers: {},
      attempts: 0,
      submitted: false,
      results: null,
      hints: null,
      fp: null
    };
  }

  function freshState() {
    var modules = {};
    ANALYSIS_IDS.forEach(function (id) {
      modules[id] = freshModuleState();
    });
    return { active: 'freq', modules: modules };
  }

  function normalizeState(raw) {
    var base = freshState();
    if (!raw || typeof raw !== 'object') {
      return base;
    }
    if (MODULES[raw.active]) {
      base.active = raw.active;
    }
    ANALYSIS_IDS.forEach(function (id) {
      var m = raw.modules && raw.modules[id];
      if (!m || typeof m !== 'object') {
        return;
      }
      var t = base.modules[id];
      t.source = m.source === 'grouped' ? 'grouped' : 'raw';
      t.basis = m.basis === 'population' ? 'population' : 'sample';
      t.answers = m.answers && typeof m.answers === 'object' ? m.answers : {};
      t.attempts = Number.isInteger(m.attempts) && m.attempts > 0 ? m.attempts : 0;
      t.submitted = m.submitted === true;
      t.results = m.results && typeof m.results === 'object' ? m.results : null;
      t.hints = m.hints && typeof m.hints === 'object' ? m.hints : null;
      t.fp = typeof m.fp === 'string' ? m.fp : null;
    });
    return base;
  }

  var state = normalizeState(readJSON(STATE_KEY, null));

  function save() {
    writeJSON(STATE_KEY, state);
  }

  function currentModule() {
    return MODULES[state.active] ? state.modules[state.active] : null;
  }

  /* -------------------- Settings access -------------------- */

  function currentSettings() {
    return (window.BPS && window.BPS.settings && window.BPS.settings.get()) || null;
  }

  function publishedTopics() {
    var ds = readJSON(DATASET_KEY, null);
    if (ds && ds.testConfig && Array.isArray(ds.testConfig.topics)) {
      return ds.testConfig.topics;
    }
    return null;
  }

  function topicEnabled(id) {
    var topics = publishedTopics();
    return !topics || topics.indexOf(id) !== -1;
  }

  function firstAvailableModule() {
    var order = ['freq', 'ct', 'disp', 'cv', 'sem'];
    for (var i = 0; i < order.length; i++) {
      var id = order[i];
      if (topicEnabled(id) && (id === 'freq' || moduleEnabled(id))) {
        return id;
      }
    }
    return 'freq';
  }

  function moduleEnabled(id) {
    var topics = publishedTopics();
    if (topics) {
      return topics.indexOf(id) !== -1;
    }
    var s = currentSettings();
    if (!s || !s.analyses) {
      return true;
    }
    return s.analyses[id] !== false;
  }

  /* ------------------------ Rendering ---------------------- */

  function buildFields(id) {
    var def = MODULES[id];
    var basis = currentModule().basis;
    fieldsEl.innerHTML = '';
    fieldLabels = {};

    def.fields.forEach(function (f) {
      var wrap = document.createElement('div');
      wrap.className = 'field';
      wrap.setAttribute('data-field', f.key);

      var label = document.createElement('label');
      label.setAttribute('for', 'an-f-' + f.key);
      label.textContent = labelFor(id, f.key, basis);

      var input = document.createElement('input');
      input.type = 'number';
      input.step = 'any';
      input.inputMode = 'decimal';
      input.autocomplete = 'off';
      input.id = 'an-f-' + f.key;

      var status = document.createElement('span');
      status.className = 'field-status';
      status.id = 'an-s-' + f.key;

      var hint = document.createElement('p');
      hint.className = 'field-hint';
      hint.id = 'an-h-' + f.key;
      hint.hidden = true;

      var note = document.createElement('p');
      note.className = 'field-note';
      note.id = 'an-n-' + f.key;
      note.hidden = true;

      wrap.appendChild(label);
      wrap.appendChild(input);
      wrap.appendChild(status);
      wrap.appendChild(hint);
      wrap.appendChild(note);
      fieldsEl.appendChild(wrap);
      fieldLabels[f.key] = label;
    });

    builtFor = id;
  }

  function refreshModuleButtons() {
    var fallback = false;
    moduleButtons.forEach(function (btn) {
      var id = btn.getAttribute('data-module');
      var enabled = id === 'freq' ? topicEnabled('freq') : moduleEnabled(id);
      btn.hidden = !enabled;
      if (!enabled && state.active === id) {
        fallback = true;
      }
    });
    if (fallback || !topicEnabled(state.active)) {
      setModule(firstAvailableModule(), { silent: true });
    }
  }

  function setModule(id, opts) {
    if (id === 'freq') {
      if (!topicEnabled('freq')) {
        id = firstAvailableModule();
      }
    } else if (!MODULES[id] || !moduleEnabled(id)) {
      id = firstAvailableModule();
    }
    state.active = id;
    save();
    save();

    moduleButtons.forEach(function (btn) {
      var active = btn.getAttribute('data-module') === id;
      btn.classList.toggle('is-active', active);
    });

    var isFreq = id === 'freq';
    if (freqModule) {
      freqModule.hidden = !isFreq;
    }
    if (panel) {
      panel.hidden = isFreq;
    }

    if (!isFreq) {
      renderModule();
    }
    if (!opts || !opts.silent) {
      // Each module behaves like its own window: the active pane
      // scrolls back to the top of that module, not the whole page.
      var area = document.getElementById('module-area');
      if (area) {
        area.scrollTop = 0;
        window.requestAnimationFrame(function () {
          area.scrollTop = 0;
        });
      }
      window.scrollTo(0, 0);
    }
  }

  function clearMarksDom() {
    setBanner(feedbackEl, '');
    if (stepsEl) {
      stepsEl.hidden = true;
    }
    if (interpretationEl) {
      interpretationEl.hidden = true;
    }
    Array.prototype.forEach.call(fieldsEl.querySelectorAll('.field-status'), function (el) {
      el.textContent = '';
      el.className = 'field-status';
    });
    Array.prototype.forEach.call(fieldsEl.querySelectorAll('.field-hint'), function (el) {
      el.hidden = true;
      el.textContent = '';
    });
  }

  function renderModule() {
    var id = state.active;
    var def = MODULES[id];
    if (!def) {
      return;
    }
    var meta = MODULE_META[id];
    var m = state.modules[id];
    var settings = currentSettings() || {};
    var ds = getDataset();
    var grouped = getGrouped();
    var hasDataset = !!ds;

    $('an-title').textContent = meta.name;
    $('an-intro').textContent = meta.intro;

    $('an-mode').textContent = settings.validation === false ? 'Validation off' : 'Validation on';
    $('an-attempts').textContent = settings.attempts > 0
      ? m.attempts + ' of ' + settings.attempts + ' attempts used'
      : 'Unlimited attempts';

    $('an-nods').hidden = hasDataset;

    if (builtFor !== id) {
      buildFields(id);
    }

    // ---- data source availability ----
    if (m.source === 'grouped' && !grouped) {
      m.source = 'raw';
      save();
      setBanner(sourceNoteEl,
        'Build your class intervals in the Class Intervals step to unlock ' +
        'frequency-distribution calculations.', 'warning');
    } else if (m.source === 'grouped') {
      setBanner(sourceNoteEl, 'Calculating from your frequency distribution table.', 'ok');
    } else {
      setBanner(sourceNoteEl, '');
    }
    sourceRadios.forEach(function (radio) {
      radio.checked = radio.value === m.source;
      if (radio.value === 'grouped') {
        radio.disabled = !grouped;
      } else {
        radio.disabled = false;
      }
    });

    // ---- basis ----
    if (basisField) {
      basisField.hidden = !def.basis;
    }
    basisRadios.forEach(function (radio) {
      radio.checked = radio.value === m.basis;
    });

    // ---- dataset change invalidates earlier checking ----
    if (ds) {
      var fp = fingerprint(ds, m.source);
      if (m.fp && m.fp !== fp) {
        m.answers = {};
        m.results = null;
        m.hints = null;
        m.submitted = false;
        m.attempts = 0;
      }
      m.fp = fp;
      save();
    }

    var ctx = null;
    if (ds) {
      ctx = m.source === 'raw' ? rawContext(ds.values) : groupedContext();
    }
    var expected = ctx ? expectedFor(id, m.basis, ctx) : null;

    var exhausted = settings.validation !== false &&
      settings.attempts > 0 &&
      m.attempts >= settings.attempts;
    var inputsDisabled = !ctx || exhausted;

    // ---- fields ----
    def.fields.forEach(function (f) {
      var input = $('an-f-' + f.key);
      var status = $('an-s-' + f.key);
      var hint = $('an-h-' + f.key);
      var note = $('an-n-' + f.key);
      if (!input) {
        return;
      }

      if (fieldLabels[f.key]) {
        fieldLabels[f.key].textContent = labelFor(id, f.key, m.basis);
      }

      var answer = m.answers[f.key];
      input.value = answer === undefined || answer === null ? '' : String(answer);

      if (!ctx) {
        input.disabled = true;
        status.textContent = '';
        status.className = 'field-status';
        hint.hidden = true;
        note.hidden = true;
        return;
      }

      var exp = expected[f.key];
      var gradable = exp !== null && exp !== undefined && isFinite(exp);
      input.disabled = !gradable || inputsDisabled;

      if (!gradable) {
        note.textContent = notGradableReason(id, f.key, m.source, m.basis, ctx);
        note.hidden = false;
        status.textContent = '';
        status.className = 'field-status';
        hint.hidden = true;
        return;
      }
      note.hidden = true;

      var answered = answer !== undefined && answer !== null &&
        String(answer).trim() !== '' && isFinite(Number(answer));

      if (m.results && answered && m.results[f.key] !== undefined && m.results[f.key] !== null) {
        var ok = m.results[f.key] === true;
        status.textContent = ok ? 'Correct' : 'Incorrect';
        status.className = 'field-status ' + (ok ? 'ok' : 'bad');
      } else {
        status.textContent = '';
        status.className = 'field-status';
      }

      if (m.hints && m.hints[f.key]) {
        hint.textContent = m.hints[f.key];
        hint.hidden = false;
      } else {
        hint.hidden = true;
        hint.textContent = '';
      }
    });

    if (submitBtn) {
      submitBtn.disabled = inputsDisabled;
    }

    // ---- feedback banner ----
    if (!ctx) {
      setBanner(feedbackEl, '');
    } else if (m.submitted && settings.validation === false) {
      setBanner(feedbackEl,
        'Answers submitted. The formulae and step-by-step breakdown are shown below.', 'info');
    } else if (m.submitted && m.results) {
      var answeredKeys = def.fields.filter(function (f) {
        var a = m.answers[f.key];
        return a !== undefined && a !== null && String(a).trim() !== '' &&
          isFinite(Number(a)) && expected[f.key] !== null &&
          expected[f.key] !== undefined && isFinite(expected[f.key]);
      });
      var correct = answeredKeys.filter(function (f) {
        return m.results[f.key] === true;
      }).length;
      if (answeredKeys.length > 0 && correct === answeredKeys.length) {
        setBanner(feedbackEl, 'Correct. All values verified.', 'ok');
      } else {
        var text = 'Recheck your calculation. ' + correct + ' of ' + answeredKeys.length +
          ' correct \u2014 see the hints below.';
        if (settings.attempts > 0) {
          var left = settings.attempts - m.attempts;
          text += left > 0 ? ' Attempts remaining: ' + left + '.' : ' No attempts remaining.';
        }
        setBanner(feedbackEl, text, 'error');
      }
    } else {
      setBanner(feedbackEl, '');
    }

    // ---- formulae and breakdown ----
    if (m.submitted && ctx) {
      stepsEl.hidden = false;
      formulaEl.innerHTML = formulaHtml(id, m.source, m.basis, ctx);
      stepGroupsEl.innerHTML = stepsHtml(id, m.source, m.basis, ctx);
      var interpretation = interpretationFor(id, m.source, m.basis, ctx);
      if (interpretation) {
        interpretationEl.textContent = interpretation;
        interpretationEl.hidden = false;
      } else {
        interpretationEl.hidden = true;
      }
    } else {
      stepsEl.hidden = true;
      interpretationEl.hidden = true;
    }
  }

  /* ------------------------ Submitting --------------------- */

  function submit() {
    var id = state.active;
    var def = MODULES[id];
    var m = currentModule();
    if (!def || !m) {
      return;
    }
    var settings = currentSettings() || {};
    var ds = getDataset();
    if (!ds) {
      return;
    }
    var ctx = m.source === 'raw' ? rawContext(ds.values) : groupedContext();
    if (!ctx) {
      return;
    }

    var entered = {};
    def.fields.forEach(function (f) {
      var input = $('an-f-' + f.key);
      var raw = input ? String(input.value).trim() : '';
      if (raw !== '' && isFinite(Number(raw))) {
        entered[f.key] = Number(raw);
      }
    });

    if (Object.keys(entered).length === 0) {
      setBanner(feedbackEl, 'Enter at least one answer before submitting.', 'info');
      return;
    }

    // Validation disabled: record the submission without judging it
    if (settings.validation === false) {
      m.submitted = true;
      m.results = null;
      m.hints = null;
      save();
      renderModule();
      return;
    }

    if (settings.attempts > 0 && m.attempts >= settings.attempts) {
      return;
    }

    var expected = expectedFor(id, m.basis, ctx);
    var alternatives = alternativesFor(id, m.source, m.basis, ctx);
    var results = {};
    var hints = {};

    Object.keys(entered).forEach(function (key) {
      var exp = expected[key];
      if (exp === null || exp === undefined || !isFinite(exp)) {
        return;   // not gradable (input is disabled, so this cannot happen)
      }
      var ok = closeEnough(entered[key], exp);
      results[key] = ok;
      if (!ok) {
        hints[key] = matchHint(entered[key], alternatives[key]) ||
          genericHint(id, key, m.source);
      }
    });

    m.attempts += 1;
    m.results = results;
    m.hints = hints;
    m.submitted = true;
    save();
    renderModule();
  }

  /* -------------------- Session report --------------------- */

  // Structured copy of every submitted analysis for the PDF export.
  function buildReport() {
    var out = [];
    var ds = getDataset();
    if (!ds) {
      return out;
    }
    ANALYSIS_IDS.forEach(function (id) {
      var m = state.modules[id];
      if (!m || !m.submitted) {
        return;
      }
      var ctx = m.source === 'raw' ? rawContext(ds.values) : groupedContext();
      if (!ctx) {
        return;
      }
      var expected = expectedFor(id, m.basis, ctx);
      out.push({
        id: id,
        name: MODULE_META[id].name,
        source: m.source === 'raw' ? 'Raw observations' : 'Frequency distribution',
        basis: MODULES[id].basis
          ? (m.basis === 'population' ? 'Population (\u00f7 n)' : 'Sample (\u00f7 n \u2212 1)')
          : null,
        formulaHtml: formulaHtml(id, m.source, m.basis, ctx),
        rows: MODULES[id].fields.map(function (f) {
          var raw = m.answers[f.key];
          var num = raw === undefined || raw === null || String(raw).trim() === ''
            ? null
            : Number(raw);
          if (num !== null && !isFinite(num)) {
            num = null;
          }
          var exp = expected[f.key];
          return {
            key: f.key,
            label: labelFor(id, f.key, m.basis),
            entered: num,
            enteredRaw: raw === undefined || raw === null ? '' : String(raw),
            expected: (exp !== null && exp !== undefined && isFinite(exp)) ? exp : null,
            correct: m.results && m.results[f.key] !== undefined && m.results[f.key] !== null
              ? m.results[f.key]
              : null,
            hint: m.hints && m.hints[f.key] ? m.hints[f.key] : null
          };
        }),
        groups: stepsFor(id, m.source, m.basis, ctx),
        interpretation: interpretationFor(id, m.source, m.basis, ctx)
      });
    });
    return out;
  }

  /* --------------------- Clear my work --------------------- */

  var CLEAR_KEYS = [
    'bps.session.v1',
    'bps.calc.v1',
    'bps.calcstate.v1',
    'bps.intervals.v1',
    'bps.prefs.v1',
    'bps.graph.v1',
    'bps.analysis.v1'
  ];

  function armClear() {
    if (clearArmed) {
      return;
    }
    clearArmed = true;
    clearBtn.classList.add('is-confirm');
    clearBtn.textContent = 'Tap again to confirm';
    clearTimer = window.setTimeout(disarmClear, 5000);
  }

  function disarmClear() {
    clearArmed = false;
    window.clearTimeout(clearTimer);
    clearBtn.classList.remove('is-confirm');
    clearBtn.textContent = 'Clear Data';
  }

  function clearWork() {
    disarmClear();
    CLEAR_KEYS.forEach(function (key) {
      try {
        window.localStorage.removeItem(key);
      } catch (err) {
        /* storage unavailable — reload still resets in-memory state */
      }
    });
    try {
      window.sessionStorage.setItem('bps.flash.v1', 'work-cleared');
    } catch (err) {
      /* ignore */
    }
    // bps.dataset.v1 (the published dataset), bps.settings.v1
    // (faculty configuration) and the faculty unlock flag are kept.
    window.location.reload();
  }

  /* ------------------------- Events ------------------------ */

  function bindEvents() {
    // Module cards are opened by app.js (openModule), which then asks
    // analysis.setModule to render the chosen module. Keeping the
    // navigation in one place avoids opening the same module twice.

    sourceRadios.forEach(function (radio) {
      radio.addEventListener('change', function () {
        var m = currentModule();
        if (!m || m.source === radio.value) {
          return;
        }
        m.source = radio.value;
        m.answers = {};
        m.results = null;
        m.hints = null;
        m.submitted = false;
        // Keep the attempt counter: only a new dataset resets it
        var ds = getDataset();
        m.fp = ds ? fingerprint(ds, m.source) : null;
        save();
        renderModule();
      });
    });

    basisRadios.forEach(function (radio) {
      radio.addEventListener('change', function () {
        var m = currentModule();
        if (!m || m.basis === radio.value) {
          return;
        }
        m.basis = radio.value;
        // Basis-dependent answers no longer apply
        ['variance', 'sd', 'cv', 'sem'].forEach(function (key) {
          delete m.answers[key];
        });
        m.results = null;
        m.hints = null;
        m.submitted = false;
        save();
        renderModule();
      });
    });

    if (fieldsEl) {
      fieldsEl.addEventListener('input', function (event) {
        var input = event.target;
        if (!input || !input.id || input.id.indexOf('an-f-') !== 0) {
          return;
        }
        var m = currentModule();
        if (!m) {
          return;
        }
        var key = input.id.slice(5);
        m.answers[key] = input.value;
        m.results = null;
        m.hints = null;
        m.submitted = false;
        save();
        clearMarksDom();
      });
    }

    if (submitBtn) {
      submitBtn.addEventListener('click', submit);
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        if (clearArmed) {
          clearWork();
        } else {
          armClear();
        }
      });
    }

    // Faculty toggles: hide/show modules immediately
    document.addEventListener('bps:settings-changed', function () {
      refreshModuleButtons();
      if (state.active !== 'freq') {
        renderModule();
      }
    });

    // A newly published dataset starts every analysis fresh
    document.addEventListener('bps:dataset-published', function () {
      ANALYSIS_IDS.forEach(function (id) {
        var m = state.modules[id];
        m.answers = {};
        m.results = null;
        m.hints = null;
        m.submitted = false;
        m.attempts = 0;
        m.fp = null;
      });
      save();
      if (state.active !== 'freq') {
        renderModule();
      }
    });

    // Edited intervals change every grouped expectation
    document.addEventListener('bps:intervals-changed', function () {
      if (state.active !== 'freq') {
        renderModule();
      }
    });
  }

  /* --------------------- Initialisation --------------------- */

  function init() {
    bindEvents();
    refreshModuleButtons();
    setModule(state.active || 'freq', { silent: true });

    // Confirmation flash after "Clear Data"
    try {
      var flash = window.sessionStorage.getItem('bps.flash.v1');
      if (flash === 'work-cleared') {
        window.sessionStorage.removeItem('bps.flash.v1');
        var cleared = 'Your work has been cleared. The published dataset and ' +
          'faculty settings were kept.';
        setBanner(utilMsg, cleared, 'ok');
        // The site reloads onto the Home page, so show the message there too.
        setBanner(document.getElementById('home-msg'), cleared, 'ok');
      }
    } catch (err) {
      /* ignore */
    }

    window.BPS = window.BPS || {};
    window.BPS.analysis = {
      setModule: setModule,
      refreshModules: refreshModuleButtons,
      getReport: buildReport,
      getState: function () {
        return JSON.parse(JSON.stringify(state));
      },
      // Test aid: expected values for the active module right now
      expectedNow: function () {
        var id = state.active;
        var m = currentModule();
        if (!m || !MODULES[id]) {
          return null;
        }
        var ds = getDataset();
        if (!ds) {
          return null;
        }
        var ctx = m.source === 'raw' ? rawContext(ds.values) : groupedContext();
        if (!ctx) {
          return null;
        }
        var expected = expectedFor(id, m.basis, ctx);
        var gradable = {};
        MODULES[id].fields.forEach(function (f) {
          var exp = expected[f.key];
          gradable[f.key] = exp !== null && exp !== undefined && isFinite(exp);
        });
        return {
          module: id,
          source: m.source,
          basis: m.basis,
          expected: expected,
          gradable: gradable,
          n: nOf(ctx),
          ctxKind: ctx.kind
        };
      }
    };
  }

  init();
})();
