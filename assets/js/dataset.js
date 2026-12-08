/* =========================================================
   Biostatistics Practical Simulator — dataset module
   Faculty dataset generation, CSV/XLSX upload, preview,
   publishing to the student workspace, shareable URLs,
   and the student dataset display.
   ========================================================= */

(function () {
  'use strict';

  var DATASET_KEY = 'bps.dataset.v1';
  var MAX_OBS = 5000;          // observation cap (keeps share links usable)
  var PREVIEW_ROWS = 15;       // rows shown in the faculty preview
  var STUDENT_ROWS = 100;      // rows rendered before the student expands
  var XLSX_SRC = 'assets/vendor/xlsx.full.min.js';

  var staged = null;           // dataset ready to publish (generated or uploaded)
  var upload = null;           // parsed upload: { headers, rows, fileName }
  var studentExpanded = false; // student table expand state
  var studentRowCount = 0;
  var stripStep = 1;           // current practical step (K/h switched at 4)

  /* ------------------------- Helpers ------------------------- */

  function $(id) {
    return document.getElementById(id);
  }

  function message(el, text, kind) {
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

  function roundTo(value, decimals) {
    var factor = Math.pow(10, decimals);
    return Math.round(value * factor) / factor;
  }

  function randomBetween(min, max, decimals) {
    return roundTo(min + Math.random() * (max - min), decimals);
  }

  function randomInt(min, max) {
    return min + Math.floor(Math.random() * (max - min + 1));
  }

  function isNumericCell(cell) {
    if (cell === null || cell === undefined) {
      return false;
    }
    if (typeof cell === 'number') {
      return isFinite(cell);
    }
    var text = String(cell).trim();
    return text !== '' && isFinite(Number(text));
  }

  function toNumber(cell) {
    if (cell === null || cell === undefined) {
      return null;
    }
    if (typeof cell === 'number') {
      return isFinite(cell) ? cell : null;
    }
    var text = String(cell).trim();
    if (text === '') {
      return null;
    }
    var value = Number(text);
    return isFinite(value) ? value : null;
  }

  function typeLabel(type) {
    if (type === 'paired') {
      return 'Paired X\u2013Y';
    }
    if (type === 'discrete') {
      return 'Discrete';
    }
    return 'Continuous';
  }

  function formatValue(value, decimals) {
    if (value === null || value === undefined) {
      return '\u2014';
    }
    return decimals > 0 ? value.toFixed(decimals) : String(value);
  }

  function detectDecimals(values) {
    var max = 0;
    for (var i = 0; i < values.length; i++) {
      var value = values[i];
      if (value === null || !isFinite(value)) {
        continue;
      }
      var text = String(value);
      var dot = text.indexOf('.');
      if (dot >= 0) {
        max = Math.max(max, Math.min(text.length - dot - 1, 6));
      }
    }
    return max;
  }

  /* ------------------- Dataset validation -------------------- */

  function isValidDataset(ds) {
    return !!(
      ds &&
      typeof ds === 'object' &&
      Array.isArray(ds.x) &&
      ds.x.length > 0 &&
      ds.x.length <= MAX_OBS &&
      typeof ds.xName === 'string' &&
      (ds.type !== 'paired' || (Array.isArray(ds.y) && ds.y.length === ds.x.length))
    );
  }

  /* ------------------- Local storage ------------------------- */

  function saveDataset(ds) {
    try {
      window.localStorage.setItem(DATASET_KEY, JSON.stringify(ds));
      return true;
    } catch (err) {
      return false;
    }
  }

  function loadDataset() {
    try {
      var raw = window.localStorage.getItem(DATASET_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      return null;
    }
  }

  /* ------------------------ Test ID -------------------------- */

  // Every published test set carries a short class code (e.g. TEST001)
  // so students can type it quickly. A per-device counter keeps codes
  // sequential; the class-sync backend rejects collisions.
  function makeTestId() {
    var sequence = 1;
    try {
      sequence = (Number(window.localStorage.getItem('bps.testseq.v1')) || 0) + 1;
      if (sequence > 9999) {
        sequence = 1;
      }
      window.localStorage.setItem('bps.testseq.v1', String(sequence));
    } catch (err) {
      sequence = Math.floor(Math.random() * 900) + 100;
    }
    var digits = String(sequence);
    while (digits.length < 3) {
      digits = '0' + digits;
    }
    return 'TEST' + digits;
  }

  function ensureTestId(ds) {
    if (!ds || typeof ds !== 'object') {
      return ds;
    }
    if (typeof ds.testId !== 'string' ||
        !/^(TEST[0-9]{3,4}|TEST-[A-Z0-9]{4,12})$/.test(ds.testId)) {
      ds.testId = makeTestId();
    }
    return ds;
  }

  /* ================== FACULTY DATASET GENERATOR ============== */

  function readGeneratorConfig() {
    var type = $('gen-type').value;
    var title = $('gen-title').value.trim() || 'Practical Dataset';
    var count = Number($('gen-n').value);
    var min = Number($('gen-min').value);
    var max = Number($('gen-max').value);
    var decimals = Number($('gen-decimals').value);
    var xName = $('gen-xname').value.trim() || 'X';
    var yName = $('gen-yname').value.trim() || 'Y';

    if (!Number.isInteger(count) || count < 1) {
      return { error: 'Number of observations must be a whole number of at least 1.' };
    }
    if (count > MAX_OBS) {
      return { error: 'Number of observations cannot exceed ' + MAX_OBS + '.' };
    }
    if (!isFinite(min) || !isFinite(max)) {
      return { error: 'Enter numeric minimum and maximum values.' };
    }
    if (min > max) {
      return { error: 'The minimum value must not exceed the maximum value.' };
    }
    if (!Number.isInteger(decimals) || decimals < 0 || decimals > 6) {
      return { error: 'Decimal places must be a whole number between 0 and 6.' };
    }

    return { type: type, title: title, count: count, min: min, max: max, decimals: decimals, xName: xName, yName: yName };
  }

  function generateDataset() {
    var errorEl = $('gen-error');
    var config = readGeneratorConfig();
    if (config.error) {
      message(errorEl, config.error, 'error');
      return;
    }
    message(errorEl, '');

    var x = [];
    var y = null;
    var i;

    if (config.type === 'paired') {
      y = [];
      for (i = 0; i < config.count; i++) {
        x.push(randomBetween(config.min, config.max, config.decimals));
        y.push(randomBetween(config.min, config.max, config.decimals));
      }
    } else if (config.type === 'discrete') {
      var low = Math.ceil(config.min);
      var high = Math.floor(config.max);
      if (low > high) {
        message(errorEl, 'A discrete dataset needs a range containing at least one whole number (for example 1 to 10).', 'error');
        return;
      }
      for (i = 0; i < config.count; i++) {
        x.push(randomInt(low, high));
      }
    } else {
      for (i = 0; i < config.count; i++) {
        x.push(randomBetween(config.min, config.max, config.decimals));
      }
    }

    staged = {
      title: config.title,
      type: config.type,
      xName: config.xName,
      yName: config.type === 'paired' ? config.yName : null,
      decimals: config.type === 'discrete' ? 0 : config.decimals,
      x: x,
      y: y,
      missing: 0,
      source: 'generated',
      testId: makeTestId()
    };

    $('btn-generate').textContent = 'Regenerate dataset';
    message($('publish-status'), '');
    hideShareBlock();
    hideClassCode();
    renderPreview();
  }

  /* ==================== CSV / XLSX UPLOAD ===================== */

  function ensureXlsx() {
    if (window.XLSX) {
      return Promise.resolve();
    }
    return new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = XLSX_SRC;
      script.onload = function () {
        resolve();
      };
      script.onerror = function () {
        reject(new Error('Could not load the XLSX reader.'));
      };
      document.head.appendChild(script);
    });
  }

  function onFileChosen(file) {
    if (!file) {
      return;
    }

    var errorEl = $('upload-error');
    message(errorEl, '');
    $('assign-block').hidden = true;
    upload = null;

    var lower = file.name.toLowerCase();
    if (/\.csv$|\.txt$/.test(lower)) {
      parseCsv(file);
    } else if (/\.xlsx$|\.xls$/.test(lower)) {
      ensureXlsx()
        .then(function () {
          parseXlsx(file);
        })
        .catch(function (err) {
          message(errorEl, err.message + ' Check your internet connection and try again.', 'error');
        });
    } else {
      message(errorEl, 'Please choose a CSV or XLSX file.', 'error');
    }
  }

  function parseCsv(file) {
    if (!window.Papa) {
      message($('upload-error'), 'The CSV reader failed to load. Reload the page and try again.', 'error');
      return;
    }
    window.Papa.parse(file, {
      skipEmptyLines: 'greedy',
      complete: function (results) {
        if (!results.data || results.data.length === 0) {
          message($('upload-error'), 'That file appears to be empty.', 'error');
          return;
        }
        handleRows(results.data, file.name);
      },
      error: function () {
        message($('upload-error'), 'The file could not be read as CSV.', 'error');
      }
    });
  }

  function parseXlsx(file) {
    var reader = new FileReader();
    reader.onload = function (event) {
      try {
        var workbook = window.XLSX.read(new Uint8Array(event.target.result), { type: 'array' });
        var firstSheet = workbook.SheetNames[0];
        if (!firstSheet) {
          message($('upload-error'), 'That workbook contains no sheets.', 'error');
          return;
        }
        var rows = window.XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet], {
          header: 1,
          blankrows: false,
          defval: null,
          raw: true
        });
        if (!rows || rows.length === 0) {
          message($('upload-error'), 'That file appears to be empty.', 'error');
          return;
        }
        handleRows(rows, file.name);
      } catch (err) {
        message($('upload-error'), 'The file could not be read as XLSX.', 'error');
      }
    };
    reader.onerror = function () {
      message($('upload-error'), 'The file could not be opened.', 'error');
    };
    reader.readAsArrayBuffer(file);
  }

  function detectHeader(rows) {
    if (rows.length < 2) {
      return false;
    }
    var first = rows[0];
    if (!first || first.length === 0) {
      return false;
    }
    var firstHasContent = first.some(function (cell) {
      return cell !== null && cell !== undefined && String(cell).trim() !== '';
    });
    if (!firstHasContent) {
      return false;
    }
    var firstAllNonNumeric = first.every(function (cell) {
      return cell === null || cell === undefined || String(cell).trim() === '' || !isNumericCell(cell);
    });
    if (!firstAllNonNumeric) {
      return false;
    }
    return (rows[1] || []).some(isNumericCell);
  }

  function handleRows(rawRows, fileName) {
    // Drop rows that are entirely empty
    var rows = rawRows.filter(function (row) {
      return Array.isArray(row) && row.some(function (cell) {
        return cell !== null && cell !== undefined && String(cell).trim() !== '';
      });
    });

    if (rows.length === 0) {
      message($('upload-error'), 'That file appears to be empty.', 'error');
      return;
    }

    var hasHeader = detectHeader(rows);
    var colCount = 0;
    rows.forEach(function (row) {
      colCount = Math.max(colCount, row.length);
    });

    if (colCount < 1) {
      message($('upload-error'), 'No columns were found in that file.', 'error');
      return;
    }

    var headers = [];
    var startRow = 0;
    if (hasHeader) {
      for (var c = 0; c < colCount; c++) {
        var cell = rows[0][c];
        var name = cell === null || cell === undefined ? '' : String(cell).trim();
        headers.push(name || 'Column ' + (c + 1));
      }
      startRow = 1;
    } else {
      for (var c2 = 0; c2 < colCount; c2++) {
        headers.push('Column ' + (c2 + 1));
      }
    }

    var dataRows = rows.slice(startRow);
    if (dataRows.length === 0) {
      message($('upload-error'), 'The file has headers but no data rows.', 'error');
      return;
    }
    if (dataRows.length > MAX_OBS) {
      message($('upload-error'), 'That file has ' + dataRows.length + ' rows; the maximum is ' + MAX_OBS + '.', 'error');
      return;
    }

    upload = { headers: headers, rows: dataRows, fileName: fileName };

    // Populate column selectors: X defaults to first column, Y to none
    var xSelect = $('col-x');
    var ySelect = $('col-y');
    xSelect.innerHTML = '';
    ySelect.innerHTML = '<option value="-1">\u2014 none \u2014</option>';

    headers.forEach(function (name, index) {
      var optX = document.createElement('option');
      optX.value = String(index);
      optX.textContent = name;
      xSelect.appendChild(optX);

      var optY = optX.cloneNode(true);
      ySelect.appendChild(optY);
    });

    xSelect.value = '0';
    ySelect.value = '-1';

    message($('upload-meta'), hasHeader
      ? 'Headers detected in \u201c' + fileName + '\u201d \u2014 ' + dataRows.length + ' data rows, ' + colCount + ' columns.'
      : 'No header row detected in \u201c' + fileName + '\u201d \u2014 using generic column names.');

    $('assign-block').hidden = false;
    buildDatasetFromUpload();
  }

  function buildDatasetFromUpload() {
    if (!upload) {
      return;
    }

    var errorEl = $('upload-error');
    var xIndex = Number($('col-x').value);
    var yIndex = Number($('col-y').value);
    var hasY = yIndex >= 0;

    if (!Number.isInteger(xIndex) || xIndex < 0 || xIndex >= upload.headers.length) {
      message(errorEl, 'Choose an X-axis variable.', 'error');
      return;
    }
    if (hasY && yIndex === xIndex) {
      message(errorEl, 'The X and Y variables must be different columns.', 'error');
      return;
    }
    message(errorEl, '');

    var x = [];
    var y = hasY ? [] : null;
    var missing = 0;

    upload.rows.forEach(function (row) {
      var vx = toNumber(row[xIndex]);
      if (vx === null) {
        missing++;
      }
      x.push(vx);

      if (y) {
        var vy = toNumber(row[yIndex]);
        if (vy === null) {
          missing++;
        }
        y.push(vy);
      }
    });

    var validX = x.filter(function (v) { return v !== null; });
    if (validX.length === 0) {
      message(errorEl, 'The selected X column contains no numeric values.', 'error');
      staged = null;
      renderPreview();
      return;
    }

    var validY = y ? y.filter(function (v) { return v !== null; }) : [];
    if (y && validY.length === 0) {
      message(errorEl, 'The selected Y column contains no numeric values.', 'error');
      staged = null;
      renderPreview();
      return;
    }

    var baseTitle = upload.fileName.replace(/\.[^.]+$/, '') || 'Uploaded Dataset';
    var allValid = validX.concat(validY);
    var allIntegers = allValid.every(function (v) { return Number.isInteger(v); });

    var type = 'continuous';
    if (y) {
      type = 'paired';
    } else if (allIntegers) {
      type = 'discrete';
    }

    staged = {
      title: baseTitle,
      type: type,
      xName: upload.headers[xIndex],
      yName: y ? upload.headers[yIndex] : null,
      decimals: detectDecimals(allValid),
      x: x,
      y: y,
      missing: missing,
      source: 'uploaded',
      testId: makeTestId()
    };

    message($('publish-status'), '');
    hideShareBlock();
    hideClassCode();
    renderPreview();
  }

  /* ======================== PREVIEW =========================== */

  function renderPreview() {
    var card = $('preview-card');
    if (!staged) {
      card.hidden = true;
      return;
    }
    card.hidden = false;

    var count = staged.x.length;
    var meta = count + ' observation' + (count === 1 ? '' : 's') + ' \u00b7 ' + typeLabel(staged.type) +
      ' \u00b7 X: ' + staged.xName;
    if (staged.y) {
      meta += ' \u00b7 Y: ' + staged.yName;
    }
    meta += staged.source === 'uploaded' ? ' \u00b7 uploaded' : ' \u00b7 generated';
    message($('preview-meta'), meta, 'info');

    // Table header
    var headRow = '<tr><th scope="col">#</th><th scope="col">' + escapeHtml(staged.xName) + '</th>';
    if (staged.y) {
      headRow += '<th scope="col">' + escapeHtml(staged.yName) + '</th>';
    }
    headRow += '</tr>';
    $('preview-head').innerHTML = headRow;

    // Table rows (preview only)
    var rows = '';
    var limit = Math.min(PREVIEW_ROWS, staged.x.length);
    for (var i = 0; i < limit; i++) {
      rows += '<tr><td class="num muted">' + (i + 1) + '</td>';
      rows += '<td class="num">' + escapeHtml(formatValue(staged.x[i], staged.decimals)) + '</td>';
      if (staged.y) {
        rows += '<td class="num">' + escapeHtml(formatValue(staged.y[i], staged.decimals)) + '</td>';
      }
      rows += '</tr>';
    }
    $('preview-body').innerHTML = rows;

    if (staged.x.length > limit) {
      rows += '';
      $('preview-meta').textContent += ' \u00b7 showing first ' + limit + ' rows';
    }

    if (staged.missing > 0) {
      message($('preview-warning'),
        staged.missing + ' value' + (staged.missing === 1 ? '' : 's') +
        ' could not be read as numbers and are shown as \u2014. They are excluded from calculations but counted here so nothing is silently discarded.',
        'warning');
    } else {
      message($('preview-warning'), '');
    }
  }

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ================== PUBLISH & SHARE URL ===================== */

  function defaultModuleFor(ds) {
    var topics = ds && ds.testConfig && Array.isArray(ds.testConfig.topics)
      ? ds.testConfig.topics
      : null;
    if (topics && topics.indexOf('freq') === -1) {
      var order = ['ct', 'disp', 'cv', 'sem'];
      for (var i = 0; i < order.length; i++) {
        if (topics.indexOf(order[i]) !== -1) {
          return order[i];
        }
      }
    }
    return 'freq';
  }

  function openFirstFor(ds) {
    if (!window.BPS) {
      return;
    }
    var moduleId = defaultModuleFor(ds);
    if (typeof window.BPS.openModule === 'function') {
      window.BPS.openModule(moduleId);
    } else {
      window.BPS.setMode('student');
    }
    if (moduleId === 'freq') {
      window.BPS.goToStep(2);
    }
  }

  function showClassCode(code) {
    var box = $('class-code-box');
    if (!box) {
      return;
    }
    $('class-code-value').textContent = code || '';
    box.hidden = !code;
  }

  function hideClassCode() {
    showClassCode('');
  }

  function cloudErrorMessage(error) {
    var key = String((error && error.message) || error || '');
    if (key === 'not_configured') {
      return 'class sync is not configured';
    }
    if (key === 'unauthorized') {
      return 'the write key is missing or wrong — open Class sync → Server settings and enter the WRITE_KEY from your Apps Script project';
    }
    if (key === 'invalid_code') {
      return 'the class sheet is running an older App Script — replace Code.gs in Apps Script, then redeploy a new version';
    }
    if (key === 'too_large') {
      return 'the dataset is too large';
    }
    if (key === 'code_exists') {
      return 'that class code is already used by a different dataset';
    }
    if (key === 'timeout' || key === 'network') {
      return 'the sheet could not be reached';
    }
    return key || 'unknown error';
  }

  function publish() {
    if (!staged) {
      return;
    }
    ensureTestId(staged);

    var topicIds = ['freq', 'ct', 'disp', 'cv', 'sem'];
    var topicBoxes = topicIds.map(function (id) {
      return document.getElementById('new-topic-' + id);
    });
    var topics = [];
    if (topicBoxes.some(function (box) { return !!box; })) {
      topics = topicIds.filter(function (id, index) {
        return topicBoxes[index] && topicBoxes[index].checked;
      });
    } else {
      var analysisSettings = (window.BPS && window.BPS.settings)
        ? window.BPS.settings.get()
        : null;
      topics.push('freq');
      if (analysisSettings && analysisSettings.analyses) {
        topicIds.slice(1).forEach(function (id) {
          if (analysisSettings.analyses[id] !== false) {
            topics.push(id);
          }
        });
      } else {
        topics = topicIds.slice();
      }
    }

    var plotIds = ['histogram', 'bar', 'polygon'];
    var plotBoxes = plotIds.map(function (id) {
      return document.getElementById('new-plot-' + id);
    });
    var plots = [];
    if (plotBoxes.some(function (box) { return !!box; })) {
      plots = plotIds.filter(function (id, index) {
        return plotBoxes[index] && plotBoxes[index].checked;
      });
    } else {
      var graphSettings = (window.BPS && window.BPS.settings)
        ? window.BPS.settings.get()
        : null;
      plots = graphSettings && Array.isArray(graphSettings.allowedTypes)
        ? graphSettings.allowedTypes.slice()
        : plotIds.slice();
    }

    staged.testConfig = {
      topics: topics,
      plots: plots,
      createdAt: new Date().toISOString()
    };

    var saved = saveDataset(staged);
    if (!saved) {
      message($('publish-status'),
        'This browser blocked local storage, so the dataset cannot stay in the workspace. Use “Copy shareable link” instead.',
        'error');
      return;
    }

    renderStudent(staged);
    var code = staged.testId;
    showClassCode(code);
    document.dispatchEvent(new CustomEvent('bps:dataset-published', { detail: staged }));
    document.dispatchEvent(new CustomEvent('bps:test-published', { detail: staged }));

    var cloud = window.BPS && window.BPS.cloud;
    if (cloud && typeof cloud.isConfigured === 'function' && cloud.isConfigured()) {
      var btn = $('btn-publish');
      btn.disabled = true;
      var attempts = 0;

      function saveStatus() {
        showClassCode(staged.testId);
        message($('publish-status'),
          'Published on this device as ' + staged.testId +
          '. Saving to the class sheet\u2026', 'ok');
      }

      function uploadError(error) {
        btn.disabled = false;
        if (String((error && error.message) || error) === 'unauthorized') {
          var settings = document.querySelector('.cloud-settings');
          if (settings) {
            settings.open = true;
          }
          var keyField = $('cloud-key');
          if (keyField) {
            keyField.focus();
          }
        }
        message($('publish-status'),
          'Published on this device as ' + staged.testId +
          ', but Google Sheets did not accept it (' + cloudErrorMessage(error) +
          '). Students on other devices will not see it until the upload works.', 'error');
      }

      function upload() {
        attempts += 1;
        saveStatus();
        cloud.save(staged).then(function (result) {
          btn.disabled = false;
          if (result && result.unconfirmed) {
            message($('publish-status'),
              'Published as ' + staged.testId + '. The class sheet upload could not be ' +
              'confirmed yet — check the spreadsheet, or press Publish again.', 'warning');
          } else {
            message($('publish-status'),
              'Published as ' + staged.testId + ' and saved to Google Sheets. Students open ' +
              'Student → Load a class dataset and type this code.', 'ok');
          }
        }).catch(function (error) {
          // Two devices can pick the same short sequential code. The
          // sheet refuses to overwrite different data, so try the next
          // code instead of losing the earlier dataset.
          if (String((error && error.message) || error) === 'code_exists' && attempts < 8) {
            staged.testId = makeTestId();
            saveDataset(staged);
            renderStudent(staged);
            upload();
            return;
          }
          uploadError(error);
        });
      }

      upload();

      // Stay on the dashboard so the class code and upload result stay visible.
      return;
    }

    message($('publish-status'),
      'Published to the student workspace. Class code: ' + code + '.', 'ok');

    if (window.BPS) {
      openFirstFor(staged);
    }
  }

  /* -------- Shareable URL: gzip + base64url encoding --------- */

  function bytesToBase64Url(bytes) {
    var binary = '';
    var chunkSize = 0x8000;
    for (var i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  }

  function base64UrlToBytes(text) {
    var normal = text.replace(/-/g, '+').replace(/_/g, '/');
    while (normal.length % 4 !== 0) {
      normal += '=';
    }
    var binary = atob(normal);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  function encodeDataset(ds) {
    var json = JSON.stringify(ds);
    var fallback = Promise.resolve('v0.' + bytesToBase64Url(new TextEncoder().encode(json)));

    if (typeof CompressionStream === 'undefined') {
      return fallback;
    }
    try {
      var stream = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
      return new Response(stream)
        .arrayBuffer()
        .then(function (buffer) {
          return 'v1.' + bytesToBase64Url(new Uint8Array(buffer));
        })
        .catch(function () {
          return fallback;
        });
    } catch (err) {
      return fallback;
    }
  }

  function decodeDataset(encoded) {
    try {
      if (encoded.indexOf('v1.') === 0) {
        if (typeof DecompressionStream === 'undefined') {
          return Promise.resolve(null);
        }
        var bytes = base64UrlToBytes(encoded.slice(3));
        var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        return new Response(stream)
          .text()
          .then(function (text) {
            return JSON.parse(text);
          })
          .catch(function () {
            return null;
          });
      }
      if (encoded.indexOf('v0.') === 0) {
        var text = new TextDecoder().decode(base64UrlToBytes(encoded.slice(3)));
        return Promise.resolve(JSON.parse(text));
      }
      return Promise.resolve(null);
    } catch (err) {
      return Promise.resolve(null);
    }
  }

  function hideShareBlock() {
    $('share-block').hidden = true;
    $('share-url').value = '';
    message($('share-msg'), '');
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(
        function () {
          return true;
        },
        function () {
          return legacyCopy(text);
        }
      );
    }
    return Promise.resolve(legacyCopy(text));
  }

  function legacyCopy(text) {
    var field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.top = '-1000px';
    field.style.left = '-1000px';
    document.body.appendChild(field);
    var copied = false;
    try {
      field.focus();
      field.select();
      field.setSelectionRange(0, text.length);
      copied = document.execCommand('copy');
    } catch (err) {
      copied = false;
    }
    if (field.parentNode) {
      field.parentNode.removeChild(field);
    }
    return copied;
  }

  function share() {
    if (!staged) {
      return;
    }
    encodeDataset(staged).then(function (encoded) {
      var base = window.location.href.split('#')[0].split('?')[0];
      var url = base + '?d=' + encoded;

      $('share-block').hidden = false;
      $('share-url').value = url;

      var note = '';
      if (url.length > 8000) {
        note = ' This link is long (' + url.length + ' characters); some messaging apps may truncate it.';
      }

      copyText(url).then(function (copied) {
        if (copied) {
          message($('share-msg'), 'Link copied to the clipboard.' + note, 'ok');
        } else {
          message($('share-msg'), 'Select the link below and copy it manually.' + note, 'info');
          $('share-url').focus();
          $('share-url').select();
        }
      });
    });
  }

  /* =================== STUDENT DATASET VIEW =================== */

  // The strip shows the raw observations while students are reading
  // the dataset, then switches to their K and h once they reach the
  // class-interval step.
  function calcValue(id) {
    var data = (window.BPS && window.BPS.readJSON)
      ? (window.BPS.readJSON('bps.calc.v1') || {})
      : {};
    var raw = data[id];
    if (raw === undefined || raw === null || String(raw).trim() === '') {
      return '\u2014';
    }
    return String(raw).trim();
  }

  function updateStripMode() {
    var khWrap = $('strip-kh');
    var scroll = $('strip-scroll');
    var hint = $('strip-hint');
    var count = $('strip-count');
    if (!khWrap || !scroll) {
      return;
    }

    var step = stripStep;
    if (window.BPS && window.BPS.getState) {
      step = Number(window.BPS.getState().step) || step;
    }
    var activeModule = null;
    if (window.BPS && window.BPS.analysis &&
        typeof window.BPS.analysis.getState === 'function') {
      var analysisState = window.BPS.analysis.getState();
      activeModule = analysisState && analysisState.active;
    }
    var showKh = step >= 4 && (!activeModule || activeModule === 'freq');

    khWrap.hidden = !showKh;
    scroll.hidden = showKh;
    if (hint) {
      hint.hidden = showKh;
    }
    if (count) {
      count.hidden = showKh;
    }

    if (showKh) {
      $('strip-k').textContent = calcValue('in-k');
      $('strip-h').textContent = calcValue('in-h');
    }
  }

  function setStripStep(step) {
    stripStep = Number(step) || 1;
    updateStripMode();
  }

  // Top-of-workspace raw data strip: every observation in a single
  // row, scrolled left to right, with the Test ID always in view.
  function renderStrip(ds) {
    var strip = $('data-strip');
    if (!strip) {
      return;
    }
    if (!ds) {
      strip.hidden = true;
      return;
    }

    var idEl = $('strip-test-id');
    if (ds.testId) {
      idEl.textContent = ds.testId;
      idEl.hidden = false;
    } else {
      idEl.hidden = true;
    }
    $('strip-title').textContent = ds.title;
    $('strip-count').textContent = 'n = ' + ds.x.length;

    var limit = Math.min(ds.x.length, 5000);
    var cells = '';
    var i;
    for (i = 0; i < limit; i++) {
      cells += '<td>' + escapeHtml(formatValue(ds.x[i], ds.decimals)) + '</td>';
    }
    var rows = '<tr><th scope="row" class="strip-label">' + escapeHtml(ds.xName) + '</th>' +
      cells + '</tr>';

    if (ds.y) {
      var yCells = '';
      for (i = 0; i < limit; i++) {
        yCells += '<td>' + escapeHtml(formatValue(ds.y[i], ds.decimals)) + '</td>';
      }
      rows += '<tr><th scope="row" class="strip-label">' + escapeHtml(ds.yName) + '</th>' +
        yCells + '</tr>';
    }

    $('strip-body').innerHTML = rows;
    $('strip-scroll').scrollLeft = 0;
    strip.hidden = false;
    updateStripMode();
  }

  // Compact dataset summary on the student module menu so the Test ID
  // is visible before a module is opened.
  function renderMenuDataset(ds) {
    var wrap = $('menu-dataset');
    if (!wrap) {
      return;
    }
    if (!ds) {
      wrap.hidden = true;
      return;
    }
    var idEl = $('menu-test-id');
    if (ds.testId) {
      idEl.textContent = ds.testId;
      idEl.hidden = false;
    } else {
      idEl.hidden = true;
    }
    $('menu-dataset-meta').textContent = ds.title + ' \u00b7 n = ' + ds.x.length;
    wrap.hidden = false;
  }

  function renderStudent(ds) {
    var block = $('student-dataset');
    var empty = $('ds-empty');

    if (!ds || !isValidDataset(ds)) {
      block.hidden = true;
      empty.hidden = false;
      renderStrip(null);
      renderMenuDataset(null);
      return;
    }

    empty.hidden = true;
    block.hidden = false;
    message($('ds-load-msg'), '');

    renderStrip(ds);
    renderMenuDataset(ds);

    $('ds-badge').textContent = typeLabel(ds.type);
    $('ds-count').textContent = ds.x.length + ' observation' + (ds.x.length === 1 ? '' : 's');
    $('ds-title').textContent = ds.title;

    var vars = 'X: ' + ds.xName;
    if (ds.y) {
      vars += ' \u00b7 Y: ' + ds.yName;
    }
    vars += ' \u00b7 values shown to ' + (ds.decimals || 0) + ' decimal place' + (ds.decimals === 1 ? '' : 's');
    if (ds.testId) {
      vars += ' \u00b7 Test ID: ' + ds.testId;
    }
    $('ds-vars').textContent = vars;

    var thead = '<tr><th scope="col">#</th><th scope="col">' + escapeHtml(ds.xName) + '</th>';
    if (ds.y) {
      thead += '<th scope="col">' + escapeHtml(ds.yName) + '</th>';
    }
    thead += '</tr>';
    $('ds-thead').innerHTML = thead;

    studentRowCount = ds.x.length;
    studentExpanded = false;
    renderStudentRows(ds);

    var expandBtn = $('btn-ds-expand');
    expandBtn.hidden = studentRowCount <= STUDENT_ROWS;
    expandBtn.textContent = 'Expand dataset';

    if (ds.missing > 0) {
      message($('ds-warning'),
        ds.missing + ' value' + (ds.missing === 1 ? '' : 's') +
        ' could not be read as numbers and appear as \u2014.',
        'warning');
    } else {
      message($('ds-warning'), '');
    }
  }

  function renderStudentRows(ds) {
    var limit = studentExpanded ? studentRowCount : Math.min(STUDENT_ROWS, studentRowCount);
    var rows = '';
    for (var i = 0; i < limit; i++) {
      rows += '<tr><td class="num muted">' + (i + 1) + '</td>';
      rows += '<td class="num">' + escapeHtml(formatValue(ds.x[i], ds.decimals)) + '</td>';
      if (ds.y) {
        rows += '<td class="num">' + escapeHtml(formatValue(ds.y[i], ds.decimals)) + '</td>';
      }
      rows += '</tr>';
    }
    $('ds-tbody').innerHTML = rows;
  }

  function toggleStudentExpand() {
    var ds = loadDataset();
    if (!isValidDataset(ds)) {
      return;
    }
    studentExpanded = !studentExpanded;
    renderStudentRows(ds);
    $('btn-ds-expand').textContent = studentExpanded ? 'Collapse dataset' : 'Expand dataset';
    if (!studentExpanded) {
      $('ds-wrap').scrollTop = 0;
    }
  }

  /* ================== SHARED LINK LOADING ===================== */

  function loadFromUrl() {
    var encoded = null;
    try {
      encoded = new URLSearchParams(window.location.search).get('d');
    } catch (err) {
      var match = /[?&]d=([^&]+)/.exec(window.location.search);
      encoded = match ? match[1] : null;
    }
    if (!encoded) {
      return;
    }

    decodeDataset(encoded).then(function (ds) {
      if (!isValidDataset(ds)) {
        message($('ds-load-msg'), 'The shared dataset link could not be read. Ask your faculty for a new link.', 'error');
        return;
      }

      ensureTestId(ds);
      var saved = saveDataset(ds);
      renderStudent(ds);
      message($('ds-load-msg'), 'Dataset loaded from a shared link.', 'ok');

      // Strip the parameter once it is safely stored, so refreshes use local storage
      if (saved) {
        try {
          var clean = window.location.href.split('?')[0].split('#')[0] + window.location.hash;
          window.history.replaceState(null, '', clean);
        } catch (err) {
          /* some browsers forbid replaceState on file:// — harmless */
        }
      }

      document.dispatchEvent(new CustomEvent('bps:dataset-published', { detail: ds }));
      // The site always opens on Home; the shared dataset is stored and
      // ready, and the student opens Student when they want to start.
      message($('home-msg'), 'Dataset received from your faculty. Choose Student to start.', 'ok');
    });
  }

  // Used by the Google Sheets loader: validate, store and open the
  // workspace exactly as if the faculty had published on this device.
  function applyRemote(ds, note) {
    if (!isValidDataset(ds)) {
      return 'invalid';
    }
    ensureTestId(ds);
    var saved = saveDataset(ds);
    renderStudent(ds);

    message($('ds-load-msg'), note || ('Dataset ' + ds.testId + ' loaded.'), 'ok');
    message($('home-msg'),
      'Class dataset ' + ds.testId + ' loaded. Choose Student to start.', 'ok');

    if (saved) {
      try {
        var clean = window.location.href.split('?')[0].split('#')[0] + window.location.hash;
        window.history.replaceState(null, '', clean);
      } catch (err) {
        /* harmless on file:// */
      }
    }

    document.dispatchEvent(new CustomEvent('bps:dataset-published', { detail: ds }));

    if (window.BPS) {
      openFirstFor(ds);
    }

    return 'ok';
  }

  /* ======================= INITIALISATION ====================== */

  function toggleGeneratorFields() {
    var type = $('gen-type').value;
    $('gen-yfield').hidden = type !== 'paired';
    $('gen-decfield').hidden = type === 'discrete';
  }

  function init() {
    // Generator
    $('gen-type').addEventListener('change', toggleGeneratorFields);
    $('btn-generate').addEventListener('click', generateDataset);
    toggleGeneratorFields();

    // Upload
    $('file-input').addEventListener('change', function (event) {
      onFileChosen(event.target.files[0]);
    });
    $('col-x').addEventListener('change', buildDatasetFromUpload);
    $('col-y').addEventListener('change', buildDatasetFromUpload);

    // Preview actions
    $('btn-publish').addEventListener('click', publish);
    $('btn-share').addEventListener('click', share);

    var copyCodeBtn = $('btn-copy-class-code');
    if (copyCodeBtn) {
      copyCodeBtn.addEventListener('click', function () {
        var code = $('class-code-value').textContent;
        copyText(code).then(function (copied) {
          var label = copyCodeBtn.textContent;
          copyCodeBtn.textContent = copied ? 'Copied' : 'Copy failed';
          window.setTimeout(function () {
            copyCodeBtn.textContent = label;
          }, 1500);
        });
      });
    }

    var openWorkspaceBtn = $('btn-open-workspace');
    if (openWorkspaceBtn) {
      openWorkspaceBtn.addEventListener('click', function () {
        openFirstFor(loadDataset());
      });
    }

    // Student view
    $('btn-ds-expand').addEventListener('click', toggleStudentExpand);

    // Faculty "new practical exercise" (Module 7): wipe the published
    // dataset, preview and share UI, then announce the empty store so
    // every downstream module refreshes.
    document.addEventListener('bps:new-exercise', function () {
      staged = null;
      try {
        window.localStorage.removeItem(DATASET_KEY);
      } catch (err) {
        /* storage unavailable — nothing to clear */
      }

      renderStudent(null);

      $('preview-card').hidden = true;
      $('share-block').hidden = true;
      $('assign-block').hidden = true;
      hideClassCode();
      $('file-input').value = '';
      message($('publish-status'), '');
      message($('gen-error'), '');
      message($('upload-error'), '');
      message($('preview-warning'), '');
      message($('share-msg'), '');

      document.dispatchEvent(new CustomEvent('bps:dataset-published', { detail: null }));
    });

    // Restore any previously published dataset, then honour shared links
    var saved = loadDataset();
    if (isValidDataset(saved)) {
      ensureTestId(saved);
      saveDataset(saved);   // persist an ID added to a pre-existing dataset
      renderStudent(saved);
    }
    loadFromUrl();
  }

  if (window.BPS) {
    window.BPS.dataset = window.BPS.dataset || {};
    window.BPS.dataset.applyRemote = applyRemote;
    window.BPS.dataset.getCurrent = loadDataset;
    window.BPS.dataset.setStep = setStripStep;
  }

  init();
})();
