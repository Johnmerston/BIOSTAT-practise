/* =========================================================
   Biostatistics Practical Simulator — frequency module
   Counts frequencies from the original dataset using the
   student's class intervals (inclusive boundaries / exclusive
   convention), renders the frequency distribution table with
   midpoints and the Module 3 validation checklist.
   ========================================================= */

(function () {
  'use strict';

  var IV_KEY = 'bps.intervals.v1';
  var DATASET_KEY = 'bps.dataset.v1';

  /* ------------------------- Helpers ------------------------- */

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

  function fmt(value) {
    if (Number.isInteger(value)) {
      return String(value);
    }
    return String(Number(value.toFixed(6)));
  }

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getDataset() {
    var ds = readJSON(DATASET_KEY, null);
    if (!ds || !Array.isArray(ds.x) || ds.x.length === 0) {
      return null;
    }
    return ds;
  }

  function getIntervals() {
    var iv = readJSON(IV_KEY, null);
    if (!iv || !Array.isArray(iv.rows) || iv.rows.length === 0) {
      return null;
    }
    return iv;
  }

  /* ------------------- Boundary derivation --------------------
     Inclusive classes are limits (10–19, 20–29…); the class
     boundaries fall halfway into the gap between consecutive
     limits, giving the spec's 9.5–19.5, 19.5–29.5, 29.5–39.5.
     Exclusive classes are already boundaries (10–20, 20–30…).
     Counting uses [low, high) for every class except the last,
     which is closed so the maximum observation is included.
  ------------------------------------------------------------- */

  function classBounds(rows, method) {
    var n = rows.length;
    var bounds = [];

    if (method !== 'inclusive') {
      for (var e = 0; e < n; e++) {
        bounds.push({ low: rows[e].lower, high: rows[e].upper });
      }
      return bounds;
    }

    // Gap AFTER each class: next lower − current upper
    var gapAfter = [];
    var i;
    for (i = 0; i < n - 1; i++) {
      gapAfter.push(rows[i + 1].lower - rows[i].upper);
    }
    if (n > 1) {
      gapAfter.push(gapAfter[gapAfter.length - 1]); // last class reuses previous gap
    } else {
      gapAfter.push(1);                             // single class fallback
    }

    // Gap BEFORE each class (shared with the previous class's after-gap)
    var gapBefore = [n > 1 ? gapAfter[0] : 1];
    for (i = 1; i < n; i++) {
      gapBefore.push(gapAfter[i - 1]);
    }

    for (i = 0; i < n; i++) {
      bounds.push({
        low: rows[i].lower - gapBefore[i] / 2,
        high: rows[i].upper + gapAfter[i] / 2
      });
    }
    return bounds;
  }

  function computeFrequencies(ds, intervals) {
    var rows = intervals.rows;
    var method = intervals.method === 'inclusive' ? 'inclusive' : 'exclusive';
    var bounds = classBounds(rows, method);

    var valid = ds.x.filter(function (value) {
      return value !== null && isFinite(value);
    });

    var frequencies = rows.map(function () {
      return 0;
    });
    var unmatched = [];

    valid.forEach(function (value) {
      for (var i = 0; i < rows.length; i++) {
        var bound = bounds[i];
        var isLast = i === rows.length - 1;
        var matches = value >= bound.low && (isLast ? value <= bound.high : value < bound.high);
        if (matches) {
          frequencies[i] += 1;
          return;
        }
      }
      unmatched.push(value);
    });

    return {
      frequencies: frequencies,
      unmatched: unmatched,
      validCount: valid.length,
      missing: ds.x.length - valid.length
    };
  }

  /* ---------------------- Validation -------------------------- */

  function plannedK() {
    var raw = $('in-k').value.trim();
    var k = Number(raw);
    if (raw === '' || !Number.isFinite(k) || k < 1) {
      return null;
    }
    return Math.round(k);
  }

  function overlapIndex(rows, method) {
    for (var i = 0; i < rows.length - 1; i++) {
      if (method === 'inclusive') {
        if (rows[i + 1].lower <= rows[i].upper) {
          return i;
        }
      } else if (rows[i + 1].lower < rows[i].upper) {
        return i;
      }
    }
    return -1;
  }

  function gapDetail(rows, method) {
    // Returns null when there is no gap, otherwise a description
    if (method === 'exclusive') {
      for (var i = 0; i < rows.length - 1; i++) {
        if (rows[i + 1].lower > rows[i].upper) {
          return 'Gap between intervals ' + (i + 1) + ' and ' + (i + 2) +
            ' (' + fmt(rows[i].upper) + ' \u2192 ' + fmt(rows[i + 1].lower) + ')';
        }
      }
      return null;
    }

    // Inclusive: consecutive spacing should be consistent.
    // Gaps are compared with a tolerance — decimal limits such as
    // 12.5 − 12.4 and 16.5 − 16.4 are both "0.1" but differ in the
    // last IEEE-754 bits, which must not read as uneven spacing.
    var gaps = [];
    for (var g = 0; g < rows.length - 1; g++) {
      gaps.push(rows[g + 1].lower - rows[g].upper);
    }
    for (var j = 1; j < gaps.length; j++) {
      if (Math.abs(gaps[j] - gaps[0]) > 1e-9 || gaps[0] <= 0) {
        return 'Uneven spacing before interval ' + (j + 2) +
          ' (gap of ' + fmt(gaps[j]) + ' after ' + fmt(rows[j].upper) +
          ', earlier gap ' + fmt(gaps[0]) + ')';
      }
    }
    return null;
  }

  function buildChecks(intervals, result) {
    var rows = intervals.rows;
    var method = intervals.method === 'inclusive' ? 'inclusive' : 'exclusive';
    var items = [];

    // 1. All observations accounted for
    if (result.unmatched.length === 0) {
      var text = 'All ' + result.validCount + ' observations accounted for';
      if (result.missing > 0) {
        text += ' (' + result.missing + ' missing value' +
          (result.missing === 1 ? '' : 's') + ' excluded)';
      }
      items.push({ pass: true, text: text });
    } else {
      var examples = result.unmatched.slice(0, 3).map(fmt).join(', ');
      items.push({
        pass: false,
        text: result.unmatched.length + ' observation' +
          (result.unmatched.length === 1 ? '' : 's') +
          (result.unmatched.length === 1 ? ' falls' : ' fall') +
          ' outside the intervals (e.g. ' + examples + ')'
      });
    }

    // 2. No observations counted twice
    var overlap = overlapIndex(rows, method);
    if (overlap === -1) {
      items.push({ pass: true, text: 'No observations counted twice \u2014 intervals do not overlap' });
    } else {
      items.push({
        pass: false,
        text: 'Intervals ' + (overlap + 1) + ' and ' + (overlap + 2) +
          ' overlap \u2014 values could be counted twice'
      });
    }

    // 3. No unintended gaps
    var gap = gapDetail(rows, method);
    items.push(gap === null
      ? { pass: true, text: 'No unintended gaps between intervals' }
      : { pass: false, text: gap });

    // 4. Interval count corresponds to K
    var k = plannedK();
    if (k === null) {
      items.push({ neutral: true, text: 'K was not entered in Calculations \u2014 interval count not checked' });
    } else if (rows.length === k) {
      items.push({ pass: true, text: 'Number of intervals matches K (' + rows.length + ' = ' + k + ')' });
    } else {
      items.push({
        pass: false,
        text: 'You planned ' + k + ' intervals but built ' + rows.length
      });
    }

    return items;
  }

  /* ------------------------ Rendering ------------------------- */

  function showEmpty(text) {
    $('freq-block').hidden = true;
    $('freq-empty').hidden = false;
    var strong = $('freq-empty').querySelector('strong');
    var span = $('freq-empty').querySelector('span');
    if (text.strong) {
      strong.textContent = text.strong;
    }
    if (text.span) {
      span.textContent = text.span;
    }
  }

  function render() {
    var intervals = getIntervals();
    var ds = getDataset();

    if (!ds) {
      showEmpty({
        strong: 'A dataset is required.',
        span: 'Frequencies are counted from the dataset your faculty published.'
      });
      return;
    }

    if (!intervals || !intervals.built) {
      showEmpty({
        strong: 'No intervals configured yet.',
        span: 'Build your class intervals in the Class Intervals step, then generate the table.'
      });
      return;
    }

    var result = computeFrequencies(ds, intervals);
    var rows = intervals.rows;
    var method = intervals.method === 'inclusive' ? 'inclusive' : 'exclusive';

    // Table rows
    var html = '';
    var total = 0;
    rows.forEach(function (row, index) {
      var frequency = result.frequencies[index];
      total += frequency;
      var midpoint = (row.lower + row.upper) / 2;
      html += '<tr>';
      html += '<td>' + escapeHtml(fmt(row.lower)) + '\u2013' + escapeHtml(fmt(row.upper)) + '</td>';
      html += '<td class="num">' + frequency + '</td>';
      html += '<td class="num">' + escapeHtml(fmt(Number(midpoint.toFixed(6)))) + '</td>';
      html += '</tr>';
    });
    $('freq-body').innerHTML = html;

    // Total row
    $('freq-foot').innerHTML =
      '<tr class="total-row">' +
      '<td>Total</td>' +
      '<td class="num">' + total + '</td>' +
      '<td class="num"></td>' +
      '</tr>';

    // Validation checklist
    var checks = buildChecks(intervals, result);
    var checksHtml = '';
    checks.forEach(function (item) {
      var cls = item.pass ? 'pass' : (item.neutral ? 'neutral' : 'fail');
      checksHtml += '<li class="' + cls + '">' + escapeHtml(item.text) + '</li>';
    });
    $('freq-checks').innerHTML = checksHtml;

    $('freq-empty').hidden = true;
    $('freq-block').hidden = false;
  }

  /* --------------------- Shared data API ---------------------
     Exposes the computed frequency distribution to the graph
     modules. Returns null until a dataset is published and the
     student has generated the frequency table.
  ------------------------------------------------------------- */

  window.BPS = window.BPS || {};
  window.BPS.frequency = {
    getData: function () {
      var intervals = getIntervals();
      var ds = getDataset();
      if (!ds || !intervals || !intervals.built) {
        return null;
      }
      var result = computeFrequencies(ds, intervals);
      var rows = intervals.rows;
      var method = intervals.method === 'inclusive' ? 'inclusive' : 'exclusive';
      return {
        method: method,
        rows: rows,
        bounds: classBounds(rows, method),
        frequencies: result.frequencies,
        midpoints: rows.map(function (row) {
          return (row.lower + row.upper) / 2;
        }),
        labels: rows.map(function (row) {
          return fmt(row.lower) + '\u2013' + fmt(row.upper);
        }),
        total: result.frequencies.reduce(function (sum, value) {
          return sum + value;
        }, 0)
      };
    }
  };

  /* ------------------------ Events ---------------------------- */

  function init() {
    $('btn-iv-edit').addEventListener('click', function () {
      if (window.BPS) {
        window.BPS.goToStep(4);
      }
    });

    document.addEventListener('bps:intervals-changed', render);
    document.addEventListener('bps:dataset-published', render);

    // Editing K re-checks the interval count
    $('in-k').addEventListener('input', render);

    render();
  }

  init();
})();
