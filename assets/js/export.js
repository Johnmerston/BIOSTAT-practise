/* =========================================================
   Biostatistics Practical Simulator — export module (Module 6)
   High-resolution PNG export of the current graph (rendered
   offscreen so no interface chrome is included) and CSV
   download of the frequency distribution table.
   ========================================================= */

(function () {
  'use strict';

  var MIN_EXPORT_W = 3840;
  var MIN_EXPORT_H = 2160;

  /* ------------------------- Elements ---------------------- */

  var emptyEl = document.getElementById('export-empty');
  var readyEl = document.getElementById('export-ready');
  var summaryEl = document.getElementById('export-summary');
  var msgEl = document.getElementById('export-msg');
  var btnPng = document.getElementById('btn-export-png');
  var btnCsv = document.getElementById('btn-export-csv');
  var btnGraphPng = document.getElementById('gc-export');
  var graphMsgEl = document.getElementById('gc-export-msg');

  /* ------------------------- Helpers ----------------------- */

  function graphApi() {
    return window.BPS && window.BPS.graphs;
  }

  function getData() {
    var data = window.BPS && window.BPS.frequency && window.BPS.frequency.getData();
    return data && data.rows && data.rows.length ? data : null;
  }

  function showMsg(el, text, kind) {
    if (!el) {
      return;
    }
    el.textContent = text;
    el.setAttribute('data-kind', kind || 'info');
    el.hidden = false;
  }

  function hideMsg(el) {
    if (el) {
      el.hidden = true;
    }
  }

  function slug(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
  }

  function roundNice(value) {
    var n = Number(value);
    return isFinite(n) ? Number(n.toPrecision(12)) : '';
  }

  /* ------------------- Export dimensions ------------------- */

  // The student's chosen graph dimensions (width x height), clamped
  // to something sane in case storage holds junk.
  function dims() {
    var api = graphApi();
    var d = api ? api.getDims() : null;
    var w = d && Number(d.width) ? Number(d.width) : 800;
    var h = d && Number(d.height) ? Number(d.height) : 450;
    w = Math.min(2400, Math.max(40, w));
    h = Math.min(1600, Math.max(40, h));
    return { w: w, h: h };
  }

  // Scale so the exported image always covers at least 1920 x 1080
  // while preserving the student's aspect ratio.
  function exportScale(w, h) {
    return Math.max(1, MIN_EXPORT_W / w, MIN_EXPORT_H / h);
  }

  function exportSize() {
    var d = dims();
    var s = exportScale(d.w, d.h);
    return {
      w: Math.max(MIN_EXPORT_W, Math.round(d.w * s)),
      h: Math.max(MIN_EXPORT_H, Math.round(d.h * s))
    };
  }

  /* ---------------------- PNG export ----------------------- */

  // Renders the current graph spec to a detached canvas at export
  // resolution. Same code path as the on-screen chart, so colours,
  // labels, title and legend are preserved exactly.
  function buildExportCanvas() {
    var api = graphApi();
    if (!api || !window.BPS.charts) {
      return null;
    }
    var spec = api.getSpec();
    if (!spec) {
      return null;
    }
    var d = dims();
    var scale = exportScale(d.w, d.h);
    var canvas = document.createElement('canvas');
    var ok = window.BPS.charts.render(canvas, spec, {
      width: d.w,
      height: d.h,
      pixelRatio: scale
    });
    return ok ? canvas : null;
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    if ('download' in link) {
      link.click();
    } else {
      // Very old mobile browsers: open the file for manual saving
      window.open(url, '_blank');
    }
    link.remove();
    window.setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 10000);
  }

  function baseName() {
    var api = graphApi();
    var spec = api ? api.getSpec() : null;
    var typeSlug = api ? api.getTypeSlug() : 'histogram';
    var titleSlug = spec && spec.style && spec.style.title
      ? slug(spec.style.title)
      : '';
    return typeSlug + (titleSlug ? '-' + titleSlug : '-frequency-distribution');
  }

  function exportPng() {
    var canvas = buildExportCanvas();
    if (!canvas) {
      showMsg(msgEl, 'Build your frequency table before exporting a graph.', 'error');
      showMsg(graphMsgEl, 'Build your frequency table before exporting.', 'error');
      return;
    }

    var name = baseName() + '.png';
    var size = canvas.width + ' \u00d7 ' + canvas.height + ' px';

    function finish(blob) {
      if (!blob) {
        showMsg(msgEl, 'The PNG could not be created in this browser.', 'error');
        showMsg(graphMsgEl, 'The PNG could not be created in this browser.', 'error');
        return;
      }
      downloadBlob(blob, name);
      showMsg(msgEl, 'Downloaded ' + name + ' (' + size + ').', 'ok');
      showMsg(graphMsgEl, 'Downloaded ' + name + ' (' + size + ').', 'ok');
    }

    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(finish, 'image/png');
    } else {
      // Fallback: data URL -> Blob
      try {
        var dataUrl = canvas.toDataURL('image/png');
        var binary = window.atob(dataUrl.split(',')[1]);
        var bytes = new Uint8Array(binary.length);
        for (var i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        finish(new Blob([bytes], { type: 'image/png' }));
      } catch (err) {
        finish(null);
      }
    }
  }

  /* ---------------------- CSV export ----------------------- */

  function csvCell(value) {
    var s = value === null || value === undefined ? '' : String(value);
    if (/[",\r\n]/.test(s)) {
      s = '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  // Frequency distribution table: Class Interval, Frequency, Midpoint.
  // BOM + CRLF so Excel opens the UTF-8 en-dashes correctly.
  function buildCsv() {
    var data = getData();
    if (!data) {
      return null;
    }
    var lines = ['Class Interval,Frequency,Midpoint'];
    for (var i = 0; i < data.rows.length; i++) {
      lines.push([
        csvCell(data.labels[i]),
        csvCell(data.frequencies[i]),
        csvCell(roundNice(data.midpoints[i]))
      ].join(','));
    }
    lines.push([csvCell('Total'), csvCell(data.total), ''].join(','));
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

  function exportCsv() {
    var csv = buildCsv();
    if (!csv) {
      showMsg(msgEl, 'Build your frequency table before downloading the CSV.', 'error');
      return;
    }
    var data = getData();
    var ds = null;
    try {
      ds = JSON.parse(window.localStorage.getItem('bps.dataset.v1'));
    } catch (err) {
      ds = null;
    }
    var titleSlug = ds && ds.title ? slug(ds.title) : '';
    var name = 'frequency-table' + (titleSlug ? '-' + titleSlug : '') + '.csv';

    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    downloadBlob(blob, name);
    showMsg(msgEl, 'Downloaded ' + name + ' (' + data.rows.length + ' classes, total ' + data.total + ').', 'ok');
  }

  /* ------------------------ State UI ----------------------- */

  function expectedPlots() {
    var ds = (window.BPS && window.BPS.dataset && window.BPS.dataset.getCurrent)
      ? window.BPS.dataset.getCurrent()
      : null;
    if (ds && ds.testConfig && Array.isArray(ds.testConfig.plots)) {
      return ds.testConfig.plots;
    }
    return null;
  }

  function refresh() {
    var data = getData();
    var has = !!data;
    var api = graphApi();
    var plots = expectedPlots();
    var hasPlots = !plots || plots.length > 0;
    var rendered = !api || typeof api.hasRendered !== 'function' || api.hasRendered();
    var canPlot = has && hasPlots && rendered;

    if (emptyEl) {
      emptyEl.hidden = has;
    }
    if (readyEl) {
      readyEl.hidden = !has;
    }
    if (btnPng) {
      btnPng.hidden = !canPlot;
      btnPng.disabled = !canPlot;
    }
    if (btnGraphPng) {
      btnGraphPng.disabled = !canPlot;
    }
    if (!has) {
      hideMsg(msgEl);
      hideMsg(graphMsgEl);
      return;
    }

    hideMsg(msgEl);
    hideMsg(graphMsgEl);

    if (summaryEl) {
      var spec = api ? api.getSpec() : null;
      var size = exportSize();
      var bits = [];
      if (canPlot && spec) {
        bits.push(api.getTypeName());
        bits.push(spec.classCount + (spec.classCount === 1 ? ' class' : ' classes'));
        bits.push(spec.total + ' observations');
        bits.push('PNG ' + size.w + ' \u00d7 ' + size.h + ' px');
      }
      summaryEl.textContent = bits.length
        ? bits.join(' \u00b7 ')
        : 'Frequency table ready for CSV download.';
    }
  }

  /* ------------------------ Events ------------------------- */

  function init() {
    if (btnPng) {
      btnPng.addEventListener('click', exportPng);
    }
    if (btnCsv) {
      btnCsv.addEventListener('click', exportCsv);
    }
    if (btnGraphPng) {
      btnGraphPng.addEventListener('click', exportPng);
    }

    document.addEventListener('bps:intervals-changed', refresh);
    document.addEventListener('bps:dataset-published', refresh);
    document.addEventListener('bps:graph-changed', refresh);

    refresh();
  }

  /* ---------------------- Shared API ------------------------ */

  window.BPS = window.BPS || {};
  window.BPS.export = {
    buildCanvas: buildExportCanvas,
    buildCsv: buildCsv,
    exportSize: exportSize
  };

  init();
})();
