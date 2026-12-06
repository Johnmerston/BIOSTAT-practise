/* =========================================================
   Biostatistics — session PDF export
   Compiles the whole work session (dataset, manual
   calculations, class intervals, frequency table, Unit I
   analyses with feedback and step-by-step working, plus the
   plots) into a print-only report and opens the browser
   print dialog, where the user chooses "Save as PDF".
   Entirely client-side — nothing is uploaded anywhere.
   ========================================================= */

(function () {
  'use strict';

  var DATASET_KEY = 'bps.dataset.v1';
  var CALC_KEY = 'bps.calc.v1';
  var CALC_STATE_KEY = 'bps.calcstate.v1';
  var STUDENT_KEY = 'bps.student.v1';

  // Lazy lookups: #print-view sits after the script tags in index.html,
  // so it does not exist yet when this file executes.
  function printViewEl() {
    return document.getElementById('print-view');
  }
  var btnTop = document.getElementById('btn-session-pdf');
  var btnStep = document.getElementById('btn-session-pdf-2');
  var msgEl = document.getElementById('util-msg');
  var modalEl = document.getElementById('pdf-modal');
  var nameInput = document.getElementById('pdf-student-name');
  var modalMsg = document.getElementById('pdf-modal-msg');
  var btnGenerate = document.getElementById('btn-pdf-generate');
  var btnPngGenerate = document.getElementById('btn-png-generate');
  var btnCancel = document.getElementById('btn-pdf-cancel');
  var pngModal = document.getElementById('png-modal');
  var pngImg = document.getElementById('png-preview-img');
  var pngSave = document.getElementById('btn-png-save');
  var pngShare = document.getElementById('btn-png-share');
  var pngOpen = document.getElementById('btn-png-open');
  var pngClose = document.getElementById('btn-png-close');
  var pngMsg = document.getElementById('png-modal-msg');
  var pngObjectUrl = null;
  var pngBlob = null;
  var pngFile = null;
  var imageBusy = false;

  var TYPE_NAMES = {
    histogram: 'Histogram',
    bar: 'Bar graph',
    polygon: 'Frequency polygon'
  };

  /* ------------------------- Helpers ----------------------- */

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

  function esc(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmt(value) {
    if (value === null || value === undefined || !isFinite(value)) {
      return '\u2014';
    }
    if (Number.isInteger(value)) {
      return String(value);
    }
    return String(Number(value.toFixed(4)));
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

  function settings() {
    return (window.BPS && window.BPS.settings && window.BPS.settings.get()) || {};
  }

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
      source: ds.source || 'unknown',
      missing: Number(ds.missing) || 0,
      paired: Array.isArray(ds.y) && ds.y.length > 0,
      testId: typeof ds.testId === 'string' ? ds.testId : null,
      values: values
    };
  }

  /* ------------------- Section builders -------------------- */

  function sectionTitle(index, title) {
    return '<h2>' + index + '. ' + esc(title) + '</h2>';
  }

  function buildDatasetSection(ds) {
    if (!ds) {
      return '<p>No dataset was loaded when this report was created.</p>';
    }
    var parts = [];
    parts.push('<p class="pv-meta"><strong>' + esc(ds.title) + '</strong> \u00b7 variable X: ' +
      esc(ds.xName) + ' \u00b7 n = ' + ds.values.length + ' valid observations' +
      (ds.missing > 0 ? ' (' + ds.missing + ' missing excluded)' : '') +
      (ds.paired ? ' \u00b7 paired Y column present (analyses use X)' : '') +
      ' \u00b7 source: ' + esc(ds.source) + '</p>');

    var shown;
    if (ds.values.length <= 60) {
      shown = ds.values.map(fmt).join(', ');
    } else {
      shown = ds.values.slice(0, 40).map(fmt).join(', ') + ', \u2026, ' +
        ds.values.slice(-10).map(fmt).join(', ');
    }
    parts.push('<p>Observations: ' + shown +
      (ds.values.length > 60 ? ' (first 40 and last 10 shown)' : '') + '.</p>');
    return parts.join('');
  }

  // Manual calculations step: Xmin, Xmax, R, K, h
  function buildCalcSection(ds) {
    var state = readJSON(CALC_STATE_KEY, null);
    var enteredMap = readJSON(CALC_KEY, null) || {};
    var fields = [
      { key: 'xmin', id: 'in-xmin', label: 'Minimum (X\u2098\u1d62\u2099)' },
      { key: 'xmax', id: 'in-xmax', label: 'Maximum (X\u2098\u2090\u2093)' },
      { key: 'R', id: 'in-range', label: 'Range (R)' },
      { key: 'k', id: 'in-k', label: 'Class intervals (K)' },
      { key: 'h', id: 'in-h', label: 'Class width (h)' }
    ];

    var anyEntered = fields.some(function (f) {
      var raw = enteredMap[f.id];
      return raw !== undefined && String(raw).trim() !== '';
    });
    if (!state && !anyEntered) {
      return null;
    }

    var cfg = settings();
    var expected = null;
    if (ds) {
      var n = ds.values.length;
      var xmin = ds.values[0];
      var xmax = ds.values[0];
      for (var vi = 1; vi < n; vi++) {
        if (ds.values[vi] < xmin) { xmin = ds.values[vi]; }
        if (ds.values[vi] > xmax) { xmax = ds.values[vi]; }
      }
      var range = xmax - xmin;
      var k = cfg.expectedK !== null && cfg.expectedK !== undefined
        ? cfg.expectedK
        : Math.max(1, Math.round(Math.sqrt(n)));
      var h = cfg.expectedH !== null && cfg.expectedH !== undefined
        ? cfg.expectedH
        : (range > 0 ? Math.ceil(range / k) : 1);
      expected = { xmin: xmin, xmax: xmax, R: range, k: k, h: h };
    }

    var submitted = !!(state && state.submitted);
    var rows = fields.map(function (f) {
      var raw = enteredMap[f.id];
      var num = raw === undefined || String(raw).trim() === '' ? null : Number(raw);
      if (num !== null && !isFinite(num)) {
        num = null;
      }
      var correct = state && state.results ? !!state.results[f.key] : null;
      var exp = submitted && expected ? expected[f.key] : null;
      var statusCell;
      if (!submitted) {
        statusCell = num !== null ? 'Not submitted' : '\u2014';
      } else if (correct === true) {
        statusCell = '<span class="pv-yes">Correct</span>';
      } else if (correct === false) {
        statusCell = '<span class="pv-no">Incorrect</span>';
      } else {
        statusCell = '\u2014';
      }
      return '<tr><td>' + esc(f.label) + '</td>' +
        '<td>' + (num !== null ? fmt(num) : '\u2014') + '</td>' +
        '<td>' + (exp !== null ? fmt(exp) : '\u2014') + '</td>' +
        '<td>' + statusCell + '</td></tr>';
    }).join('');

    var html = '<table><thead><tr><th>Value</th><th>Your answer</th>' +
      '<th>Expected</th><th>Result</th></tr></thead><tbody>' + rows + '</tbody></table>';

    if (state && state.attemptsUsed) {
      html += '<p class="pv-meta">Attempts used: ' + state.attemptsUsed +
        (cfg.attempts > 0 ? ' of ' + cfg.attempts : '') + '.</p>';
    }

    if (submitted && expected && ds) {
      var lines = [
        'Valid observations: n = ' + ds.values.length + '.',
        'R = X\u2098\u2090\u2093 \u2212 X\u2098\u1d62\u2099 = ' + fmt(expected.xmax) + ' \u2212 ' +
          fmt(expected.xmin) + ' = ' + fmt(expected.R) + '.',
        (cfg.expectedK !== null && cfg.expectedH !== undefined && cfg.expectedK !== undefined
          ? 'K = ' + fmt(expected.k) + ' (faculty override).'
          : 'K = round(\u221an) = round(' + fmt(Math.sqrt(ds.values.length)) + ') = ' +
              fmt(expected.k) + '.'),
        (cfg.expectedH !== null && cfg.expectedH !== undefined
          ? 'h = ' + fmt(expected.h) + ' (faculty override).'
          : 'h = R \u00f7 K = ' + fmt(expected.R) + ' \u00f7 ' + fmt(expected.k) +
              ' = ' + fmt(Number((expected.R / expected.k).toFixed(4))) +
              ', rounded up to ' + fmt(expected.h) + '.')
      ];
      html += '<div class="step-group"><h5>How the expected values are found</h5><ol>' +
        lines.map(function (line, i) {
          return '<li' + (i === lines.length - 1 ? ' class="step-final"' : '') + '>' +
            line + '</li>';
        }).join('') + '</ol></div>';
    }
    return html;
  }

  function buildFreqSection() {
    var api = window.BPS && window.BPS.frequency;
    var data = api ? api.getData() : null;
    if (!data || !data.rows.length) {
      return null;
    }
    var rows = data.rows.map(function (row, i) {
      return '<tr><td>' + esc(data.labels[i]) + '</td>' +
        '<td>' + data.frequencies[i] + '</td>' +
        '<td>' + fmt(data.midpoints[i]) + '</td></tr>';
    }).join('');
    return '<p class="pv-meta">Method: ' +
      (data.method === 'inclusive' ? 'inclusive class limits' : 'exclusive class limits') +
      ' \u00b7 ' + data.rows.length + ' classes \u00b7 total frequency ' + data.total + '.</p>' +
      '<table><thead><tr><th>Class interval</th><th>Frequency</th><th>Midpoint</th>' +
      '</tr></thead><tbody>' + rows +
      '<tr><td><strong>Total</strong></td><td><strong>' + data.total +
      '</strong></td><td></td></tr></tbody></table>';
  }

  function buildAnalysisSections() {
    var api = window.BPS && window.BPS.analysis;
    if (!api || typeof api.getReport !== 'function') {
      return [];
    }
    return api.getReport().map(function (item) {
      var html = '<p class="pv-meta">Data source: ' + esc(item.source) +
        (item.basis ? ' \u00b7 basis: ' + esc(item.basis) : '') + '</p>';

      var rows = item.rows.map(function (row) {
        var status;
        if (row.correct === true) {
          status = '<span class="pv-yes">Correct</span>';
        } else if (row.correct === false) {
          status = '<span class="pv-no">Incorrect</span>';
        } else {
          status = '\u2014';
        }
        return '<tr><td>' + esc(row.label) + '</td>' +
          '<td>' + (row.entered !== null ? fmt(row.entered) : '\u2014') + '</td>' +
          '<td>' + (row.expected !== null ? fmt(row.expected) : '\u2014') + '</td>' +
          '<td>' + status + '</td></tr>';
      }).join('');

      html += '<table><thead><tr><th>Measure</th><th>Your answer</th>' +
        '<th>Expected</th><th>Result</th></tr></thead><tbody>' + rows + '</tbody></table>';

      var hints = item.rows.filter(function (row) {
        return row.correct === false && row.hint;
      });
      if (hints.length) {
        html += '<p class="pv-meta"><strong>Hints shown:</strong> ' +
          hints.map(function (row) {
            return esc(row.label) + ' \u2014 ' + esc(row.hint);
          }).join(' ') + '</p>';
      }

      html += '<div class="formula-box">' + item.formulaHtml + '</div>';

      html += item.groups.map(function (g) {
        return '<div class="step-group"><h5>' + esc(g.title) + '</h5><ol>' +
          g.lines.map(function (line, i) {
            return '<li' + (i === g.lines.length - 1 ? ' class="step-final"' : '') + '>' +
              line + '</li>';
          }).join('') + '</ol></div>';
      }).join('');

      if (item.interpretation) {
        html += '<div class="note-box">' + esc(item.interpretation) + '</div>';
      }
      return { title: item.name, html: html };
    });
  }

  /* ------------------------- Plots -------------------------- */

  function renderPlot(type) {
    var graphs = window.BPS && window.BPS.graphs;
    var charts = window.BPS && window.BPS.charts;
    if (!graphs || !charts || typeof graphs.getSpecFor !== 'function') {
      return null;
    }
    var spec = graphs.getSpecFor(type);
    if (!spec) {
      return null;
    }
    var canvas = document.createElement('canvas');
    var ok = charts.render(canvas, spec, {
      width: 800,
      height: 450,
      pixelRatio: 1.5
    });
    if (!ok) {
      return null;
    }
    try {
      return canvas.toDataURL('image/png');
    } catch (err) {
      return null;
    }
  }

  function buildPlotsSection() {
    var cfg = settings();
    var types = Array.isArray(cfg.allowedTypes) && cfg.allowedTypes.length
      ? cfg.allowedTypes
      : ['histogram', 'bar', 'polygon'];
    var parts = [];
    types.forEach(function (type) {
      var url = renderPlot(type);
      if (url) {
        parts.push('<p><strong>' + esc(TYPE_NAMES[type] || type) + '</strong></p>' +
          '<img src="' + url + '" alt="' + esc(TYPE_NAMES[type] || type) + '">');
      }
    });
    return parts.length ? parts.join('') : null;
  }

  /* --------------------- Report assembly -------------------- */

  function buildHtml(studentName) {
    var ds = getDataset();
    var sections = [];
    var body = [];
    var student = String(studentName || '').trim();

    body.push(sectionTitle(sections.length + 1, 'Dataset'));
    body.push(buildDatasetSection(ds));
    sections.push('Dataset');

    var calcHtml = buildCalcSection(ds);
    if (calcHtml) {
      body.push(sectionTitle(sections.length + 1, 'Manual calculations (Xmin, Xmax, R, K, h)'));
      body.push(calcHtml);
      sections.push('Manual calculations (Xmin, Xmax, R, K, h)');
    }

    var freqHtml = buildFreqSection();
    if (freqHtml) {
      body.push(sectionTitle(sections.length + 1, 'Class intervals & frequency distribution'));
      body.push(freqHtml);
      sections.push('Class intervals & frequency distribution');
    }

    var analysisSections = buildAnalysisSections();
    analysisSections.forEach(function (item) {
      body.push(sectionTitle(sections.length + 1, item.title));
      body.push(item.html);
      sections.push(item.title);
    });

    var plotsHtml = buildPlotsSection();
    if (plotsHtml) {
      body.push(sectionTitle(sections.length + 1, 'Plots'));
      body.push(plotsHtml);
      sections.push('Plots');
    }

    var head = '<h1>Biostatistics \u2014 Session report</h1>' +
      '<p class="pv-meta"><strong>Student:</strong> ' + esc(student || '\u2014') + '</p>' +
      '<p class="pv-meta">' +
      (ds && ds.testId ? '<strong>Test ID:</strong> ' + esc(ds.testId) + ' \u00b7 ' : '') +
      'Generated ' + esc(new Date().toLocaleString()) +
      (ds ? ' \u00b7 Dataset: ' + esc(ds.title) + ' (n = ' + ds.values.length + ')' : '') +
      ' \u00b7 Sections: ' + sections.length + '</p>';

    if (sections.length === 1 && !ds) {
      body.push('<p>There is nothing to report yet \u2014 publish a dataset and start working.</p>');
    }

    return head + body.join('');
  }

  /* --------------------- Student name ----------------------- */

  function loadStudentName() {
    var saved = readJSON(STUDENT_KEY, null);
    return saved && typeof saved.name === 'string' ? saved.name : '';
  }

  function saveStudentName(name) {
    try {
      window.localStorage.setItem(STUDENT_KEY, JSON.stringify({ name: name }));
    } catch (err) {
      /* storage unavailable — the name is still used for this export */
    }
  }

  function openNameDialog() {
    if (!modalEl) {
      exportSession();
      return;
    }
    if (nameInput) {
      nameInput.value = loadStudentName();
    }
    setExportBusy(false);
    setBanner(modalMsg, '');
    modalEl.hidden = false;
    window.setTimeout(function () {
      if (nameInput) {
        nameInput.focus();
        nameInput.select();
      }
    }, 30);
  }

  function setExportBusy(busy) {
    [btnGenerate, btnPngGenerate, btnCancel].forEach(function (button) {
      if (button) {
        button.disabled = !!busy;
      }
    });
  }

  function closeNameDialog() {
    if (modalEl) {
      modalEl.hidden = true;
    }
    setBanner(modalMsg, '');
  }

  function readName() {
    var name = nameInput ? nameInput.value.trim() : '';
    if (!name) {
      setBanner(modalMsg, 'Enter your name before generating the report.', 'error');
      if (nameInput) {
        nameInput.focus();
      }
      return null;
    }
    return name;
  }

  function confirmExport() {
    var name = readName();
    if (!name) {
      return;
    }
    saveStudentName(name);
    closeNameDialog();
    exportSession(name);
  }

  function confirmPngExport() {
    var name = readName();
    if (!name) {
      return;
    }
    saveStudentName(name);
    setExportBusy(true);
    setBanner(modalMsg,
      'Building the session image\u2026 this can take a few seconds.', 'info');

    exportImage(name).then(function () {
      setExportBusy(false);
      closeNameDialog();
    }).catch(function (error) {
      setExportBusy(false);
      var detail = String((error && error.message) || error || '');
      setBanner(modalMsg,
        'Could not build the PNG on this browser. Try Export PDF instead.' +
        (detail ? ' (' + detail + ')' : ''), 'error');
    });
  }

  /* ------------------------ Export -------------------------- */

  function exportSession(studentName) {
    var printView = printViewEl();
    if (!printView) {
      return;
    }
    var name = String(studentName || loadStudentName() || '').trim();
    if (!name) {
      // Name is required on the report — ask for it first.
      openNameDialog();
      return;
    }

    printView.innerHTML = buildHtml(name);
    printView.setAttribute('aria-hidden', 'false');

    setBanner(msgEl,
      'Your session report is ready \u2014 choose \u201cSave as PDF\u201d in the print dialog.', 'info');

    var cleaned = false;
    function cleanup() {
      if (cleaned) {
        return;
      }
      cleaned = true;
      window.removeEventListener('afterprint', cleanup);
      printView.innerHTML = '';
      printView.setAttribute('aria-hidden', 'true');
    }

    window.addEventListener('afterprint', cleanup);
    window.print();
    // Some mobile browsers never fire afterprint — clean up shortly
    // after the (blocking) print call returns.
    window.setTimeout(cleanup, 2000);
  }

  /* --------------------- PNG image export ------------------- */

  var HTML_TO_IMAGE_SRC = 'assets/vendor/html-to-image.min.js?v=20261206-9';
  var imageLoader = null;

  function ensureHtmlToImage() {
    if (window.htmlToImage) {
      return Promise.resolve(window.htmlToImage);
    }
    if (imageLoader) {
      return imageLoader;
    }
    imageLoader = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = HTML_TO_IMAGE_SRC;
      script.onload = function () {
        if (window.htmlToImage) {
          resolve(window.htmlToImage);
        } else {
          imageLoader = null;
          reject(new Error('The image library did not start.'));
        }
      };
      script.onerror = function () {
        imageLoader = null;
        reject(new Error('Could not load the image library.'));
      };
      document.head.appendChild(script);
    });
    return imageLoader;
  }

  function waitForImages(node) {
    var images = Array.prototype.slice.call(node.querySelectorAll('img'));
    return Promise.all(images.map(function (img) {
      if (img.complete) {
        return null;
      }
      return new Promise(function (resolve) {
        img.onload = resolve;
        img.onerror = resolve;
      });
    }));
  }

  function renderReportImage(studentName) {
    var node = document.createElement('div');
    node.id = 'image-report';
    node.setAttribute('aria-hidden', 'true');
    node.innerHTML = buildHtml(studentName);
    document.body.appendChild(node);

    var fontsReady = (document.fonts && document.fonts.ready)
      ? document.fonts.ready
      : Promise.resolve();

    return fontsReady.then(function () {
      return waitForImages(node);
    }).then(function () {
      var width = Math.max(1, node.offsetWidth);
      var height = Math.max(1, node.offsetHeight);
      // Keep the canvas inside the area most mobile browsers can handle,
      // and below Safari's per-dimension canvas limit.
      var ratio = 1.25;
      var maxArea = 16000000;
      var maxDim = 8192;
      if (width * height * ratio * ratio > maxArea) {
        ratio = Math.sqrt(maxArea / (width * height));
      }
      if (height * ratio > maxDim) {
        ratio = maxDim / height;
      }
      if (width * ratio > maxDim) {
        ratio = maxDim / width;
      }
      ratio = Math.max(0.5, Math.min(1.5, ratio));

      return window.htmlToImage.toPng(node, {
        backgroundColor: '#ffffff',
        pixelRatio: ratio,
        cacheBust: true,
        width: width,
        height: height,
        style: {
          position: 'static',
          left: '0',
          top: '0',
          margin: '0'
        }
      });
    }).then(function (dataUrl) {
      if (node.parentNode) {
        node.parentNode.removeChild(node);
      }
      return dataUrl;
    }, function (error) {
      if (node.parentNode) {
        node.parentNode.removeChild(node);
      }
      throw error;
    });
  }

  function dataUrlToBlob(dataUrl) {
    try {
      var comma = dataUrl.indexOf(',');
      var meta = dataUrl.slice(0, comma);
      var mime = (meta.match(/data:([^;]+)/) || [])[1] || 'image/png';
      var binary = window.atob(dataUrl.slice(comma + 1));
      var bytes = new Uint8Array(binary.length);
      for (var i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new Blob([bytes], { type: mime });
    } catch (err) {
      return null;
    }
  }

  function openPngPreview(dataUrl) {
    if (!pngModal) {
      setBanner(msgEl, 'Session image ready, but the preview could not open.', 'error');
      return;
    }

    if (pngImg) {
      pngImg.src = dataUrl;
    }

    var ds = getDataset();
    var filename = 'biostatistics-' + ((ds && ds.testId) ? ds.testId : 'session') + '.png';

    if (pngSave) {
      pngSave.href = dataUrl;
      pngSave.download = filename;
    }

    if (pngObjectUrl && pngObjectUrl.indexOf('blob:') === 0) {
      window.URL.revokeObjectURL(pngObjectUrl);
    }
    pngBlob = dataUrlToBlob(dataUrl);
    pngObjectUrl = pngBlob
      ? window.URL.createObjectURL(pngBlob)
      : dataUrl;

    pngFile = null;
    if (pngShare) {
      pngShare.hidden = true;
      if (pngBlob && window.File && navigator.canShare) {
        try {
          pngFile = new File([pngBlob], filename, { type: 'image/png' });
          if (navigator.canShare({ files: [pngFile] })) {
            pngShare.hidden = false;
          }
        } catch (err) {
          pngShare.hidden = true;
        }
      }
    }

    setBanner(pngMsg, '');
    pngModal.hidden = false;
    window.setTimeout(function () {
      if (pngClose) {
        pngClose.focus();
      }
    }, 30);
  }

  function sharePng() {
    if (!pngFile || !navigator.share) {
      return;
    }
    navigator.share({
      files: [pngFile],
      title: 'Biostatistics session report'
    }).catch(function () {
      /* user cancelled or sharing is unavailable */
    });
  }

  function closePngPreview() {
    if (pngModal) {
      pngModal.hidden = true;
    }
    if (pngObjectUrl && pngObjectUrl.indexOf('blob:') === 0) {
      window.URL.revokeObjectURL(pngObjectUrl);
    }
    pngObjectUrl = null;
    pngBlob = null;
    pngFile = null;
    if (pngShare) {
      pngShare.hidden = true;
    }
    setBanner(pngMsg, '');
  }

  function openPngInTab() {
    if (!pngObjectUrl) {
      return;
    }
    var opened = window.open(pngObjectUrl, '_blank', 'noopener');
    if (!opened) {
      setBanner(pngMsg,
        'Your browser blocked the new tab. Long-press the image and choose Save to Photos.',
        'error');
    }
  }

  function exportImage(studentName) {
    if (imageBusy) {
      return Promise.reject(new Error('An image is already being built.'));
    }
    var name = String(studentName || loadStudentName() || '').trim();
    if (!name) {
      openNameDialog();
      return Promise.reject(new Error('A student name is required.'));
    }

    imageBusy = true;
    setBanner(msgEl, 'Building the session image\u2026 this can take a few seconds.', 'info');

    return ensureHtmlToImage()
      .then(function () {
        return renderReportImage(name);
      })
      .then(function (dataUrl) {
        imageBusy = false;
        setBanner(msgEl, 'Session image ready.', 'ok');
        openPngPreview(dataUrl);
      })
      .catch(function (error) {
        imageBusy = false;
        var detail = String((error && error.message) || error || '');
        setBanner(msgEl,
          'Could not build the PNG on this browser. Try Export PDF instead.' +
          (detail ? ' (' + detail + ')' : ''), 'error');
        throw error;
      });
  }

  function init() {
    if (btnTop) {
      btnTop.addEventListener('click', openNameDialog);
    }
    if (btnStep) {
      btnStep.addEventListener('click', openNameDialog);
    }
    if (btnGenerate) {
      btnGenerate.addEventListener('click', confirmExport);
    }
    if (btnPngGenerate) {
      btnPngGenerate.addEventListener('click', confirmPngExport);
    }
    if (btnCancel) {
      btnCancel.addEventListener('click', closeNameDialog);
    }
    if (modalEl) {
      modalEl.addEventListener('click', function (event) {
        if (event.target === modalEl) {
          closeNameDialog();
        }
      });
    }
    if (pngClose) {
      pngClose.addEventListener('click', closePngPreview);
    }
    if (pngOpen) {
      pngOpen.addEventListener('click', openPngInTab);
    }
    if (pngShare) {
      pngShare.addEventListener('click', sharePng);
    }
    if (pngModal) {
      pngModal.addEventListener('click', function (event) {
        if (event.target === pngModal) {
          closePngPreview();
        }
      });
    }
    if (nameInput) {
      nameInput.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
          event.preventDefault();
          confirmPngExport();
        }
      });
    }
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') {
        return;
      }
      if (pngModal && !pngModal.hidden) {
        closePngPreview();
      } else if (modalEl && !modalEl.hidden) {
        closeNameDialog();
      }
    });

    window.BPS = window.BPS || {};
    window.BPS.pdf = {
      exportSession: exportSession,
      exportImage: exportImage,
      build: buildHtml
    };
  }

  init();
})();
