/* =========================================================
   Biostatistics — faculty answer-sheet export
   Builds a "Faculty Copy" of the generated test: code, date,
   selected topics, expected results and optional plot list.
   ========================================================= */

(function () {
  'use strict';

  var TOPIC_LABELS = {
    freq: 'Frequency Distribution',
    ct: 'Central Tendency',
    disp: 'Dispersion',
    cv: 'Coefficient of Variation',
    sem: 'Standard Error'
  };

  var PLOT_LABELS = {
    histogram: 'Histogram',
    bar: 'Bar graph',
    polygon: 'Frequency polygon'
  };

  var HTML_TO_IMAGE_SRC = 'assets/vendor/html-to-image.min.js?v=20261206-15';
  var imageLoader = null;
  var current = null;

  function $(id) {
    return document.getElementById(id);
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

  function pct(value) {
    return value === null || !isFinite(value) ? '\u2014' : value.toFixed(2) + '%';
  }

  function table(headers, rows) {
    var html = '<table><thead><tr>';
    headers.forEach(function (h) {
      html += '<th>' + esc(h) + '</th>';
    });
    html += '</tr></thead><tbody>';
    rows.forEach(function (row) {
      html += '<tr>';
      row.forEach(function (cell) {
        html += '<td>' + esc(cell) + '</td>';
      });
      html += '</tr>';
    });
    html += '</tbody></table>';
    return html;
  }

  function statistics(values) {
    var n = values.length;
    var sorted = values.slice().sort(function (a, b) { return a - b; });
    var sum = values.reduce(function (a, b) { return a + b; }, 0);
    var mean = n ? sum / n : null;
    var median = null;
    if (n) {
      median = n % 2 === 1
        ? sorted[(n - 1) / 2]
        : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
    }

    var freq = {};
    values.forEach(function (v) {
      var key = String(v);
      freq[key] = (freq[key] || 0) + 1;
    });
    var best = 0;
    var modes = [];
    Object.keys(freq).forEach(function (key) {
      if (freq[key] > best) {
        best = freq[key];
        modes = [Number(key)];
      } else if (freq[key] === best) {
        modes.push(Number(key));
      }
    });
    modes.sort(function (a, b) { return a - b; });

    var varSample = null;
    var varPop = null;
    if (mean !== null) {
      var sq = values.reduce(function (acc, v) {
        return acc + Math.pow(v - mean, 2);
      }, 0);
      varPop = n ? sq / n : null;
      varSample = n > 1 ? sq / (n - 1) : null;
    }
    var sdSample = varSample !== null ? Math.sqrt(varSample) : null;
    var sdPop = varPop !== null ? Math.sqrt(varPop) : null;

    return {
      n: n,
      sum: sum,
      mean: mean,
      median: median,
      modes: modes,
      bestFreq: best,
      mode: modes.length === 1 && best > 1 ? modes[0] : null,
      min: n ? sorted[0] : null,
      max: n ? sorted[n - 1] : null,
      range: n ? sorted[n - 1] - sorted[0] : null,
      varSample: varSample,
      sdSample: sdSample,
      varPop: varPop,
      sdPop: sdPop,
      cv: sdSample !== null && mean > 0 ? (sdSample / mean) * 100 : null,
      sem: sdSample !== null && n > 0 ? sdSample / Math.sqrt(n) : null
    };
  }

  function frequencyRows(values, stats, settings) {
    var k = settings && Number(settings.expectedK) >= 1
      ? Math.round(Number(settings.expectedK))
      : Math.max(1, Math.round(Math.sqrt(stats.n)));
    var h = settings && Number(settings.expectedH) > 0
      ? Number(settings.expectedH)
      : (stats.range > 0 ? Math.ceil(stats.range / k) : 1);

    var rows = [];
    if (!stats.n) {
      return { k: k, h: h, rows: rows };
    }
    if (!(h > 0)) {
      h = 1;
    }

    for (var i = 0; i < k; i++) {
      var low = stats.min + i * h;
      var high = i === k - 1 ? Math.max(stats.max, low + h) : low + h;
      var isLast = i === k - 1;
      var count = values.filter(function (v) {
        return v >= low - 1e-9 && (isLast ? v <= high + 1e-9 : v < high - 1e-9);
      }).length;
      rows.push([fmt(low) + '\u2013' + fmt(high), String(count)]);
    }
    return { k: k, h: h, rows: rows };
  }

  function buildHtml(dataset) {
    var config = dataset.testConfig || {};
    var topics = Array.isArray(config.topics) ? config.topics : Object.keys(TOPIC_LABELS);
    var plots = Array.isArray(config.plots) ? config.plots : [];
    var values = (dataset.x || []).filter(function (v) {
      return v !== null && v !== undefined && isFinite(v);
    });
    var stats = statistics(values);
    var settings = (window.BPS && window.BPS.settings) ? window.BPS.settings.get() : {};
    var freq = frequencyRows(values, stats, settings);
    var when = config.createdAt ? new Date(config.createdAt) : new Date();
    var dateText = isNaN(when.getTime()) ? String(config.createdAt || '') : when.toLocaleString();
    var code = dataset.testId || '';
    var body = [];

    body.push('<h1>Biostatistics \u2014 Faculty Copy</h1>');
    body.push('<p><span style="display:inline-block;padding:4px 10px;border-radius:999px;' +
      'background:#f05b55;color:#fff;font-weight:700;font-size:12px;letter-spacing:.06em;' +
      'print-color-adjust:exact;-webkit-print-color-adjust:exact;">FACULTY COPY</span></p>');
    body.push('<p class="pv-meta"><strong>Test code:</strong> ' + esc(code) +
      ' \u00b7 <strong>Date:</strong> ' + esc(dateText) +
      ' \u00b7 <strong>Dataset:</strong> ' + esc(dataset.title || 'Practical Dataset') +
      ' (n = ' + stats.n + ')</p>');

    body.push('<h2>Test coverage</h2>');
    body.push('<p><strong>Topics:</strong> ' +
      esc(topics.map(function (t) { return TOPIC_LABELS[t] || t; }).join(', ') || 'None') + '</p>');
    body.push('<p><strong>Plots expected:</strong> ' +
      esc(plots.map(function (p) { return PLOT_LABELS[p] || p; }).join(', ') || 'None') + '</p>');

    body.push('<h2>Dataset</h2>');
    var shown = stats.n <= 80
      ? values.map(fmt).join(', ')
      : values.slice(0, 60).map(fmt).join(', ') + ', \u2026, ' +
        values.slice(-10).map(fmt).join(', ');
    body.push('<p>Observations: ' + esc(shown) + '.</p>');

    if (topics.indexOf('freq') !== -1) {
      body.push('<h2>Frequency distribution \u2014 expected answers</h2>');
      body.push(table(['Measure', 'Expected'], [
        ['Minimum (Xmin)', fmt(stats.min)],
        ['Maximum (Xmax)', fmt(stats.max)],
        ['Range (R)', fmt(stats.range)],
        ['Class intervals (K)', fmt(freq.k)],
        ['Class width (h)', fmt(freq.h)]
      ]));
      body.push('<p class="pv-meta">Model frequency table using exclusive classes starting at Xmin.</p>');
      body.push(table(['Class interval', 'Frequency'], freq.rows));
    }

    if (topics.indexOf('ct') !== -1) {
      body.push('<h2>Central tendency \u2014 expected answers</h2>');
      body.push(table(['Measure', 'Expected'], [
        ['Arithmetic mean', fmt(stats.mean)],
        ['Median', fmt(stats.median)],
        ['Mode', stats.mode !== null ? fmt(stats.mode) : 'No unique mode']
      ]));
    }

    if (topics.indexOf('disp') !== -1) {
      body.push('<h2>Dispersion \u2014 expected answers</h2>');
      body.push(table(['Measure', 'Expected'], [
        ['Minimum', fmt(stats.min)],
        ['Maximum', fmt(stats.max)],
        ['Range', fmt(stats.range)],
        ['Sample variance (s\u00b2)', fmt(stats.varSample)],
        ['Sample standard deviation (s)', fmt(stats.sdSample)],
        ['Population variance (\u03c3\u00b2)', fmt(stats.varPop)],
        ['Population standard deviation (\u03c3)', fmt(stats.sdPop)]
      ]));
    }

    if (topics.indexOf('cv') !== -1) {
      body.push('<h2>Coefficient of variation \u2014 expected answer</h2>');
      body.push(table(['Measure', 'Expected'], [
        ['Coefficient of variation (CV)', pct(stats.cv)]
      ]));
      body.push('<p class="pv-meta">CV = sample SD \u00f7 mean \u00d7 100.</p>');
    }

    if (topics.indexOf('sem') !== -1) {
      body.push('<h2>Standard error \u2014 expected answer</h2>');
      body.push(table(['Measure', 'Expected'], [
        ['Standard error of the mean (SEM)', fmt(stats.sem)]
      ]));
      body.push('<p class="pv-meta">SEM = sample SD \u00f7 \u221an.</p>');
    }

    body.push('<p class="pv-meta">Faculty Copy \u00b7 ' + esc(code) + ' \u00b7 ' + esc(dateText) + '</p>');
    return body.join('');
  }

  function renderToImage(html) {
    return new Promise(function (resolve, reject) {
      if (window.htmlToImage) {
        resolve(window.htmlToImage);
        return;
      }
      if (imageLoader) {
        imageLoader.then(resolve, reject);
        return;
      }
      imageLoader = new Promise(function (res, rej) {
        var script = document.createElement('script');
        script.src = HTML_TO_IMAGE_SRC;
        script.onload = function () {
          if (window.htmlToImage) {
            res(window.htmlToImage);
          } else {
            imageLoader = null;
            rej(new Error('The image library did not start.'));
          }
        };
        script.onerror = function () {
          imageLoader = null;
          rej(new Error('Could not load the image library.'));
        };
        document.head.appendChild(script);
      });
      imageLoader.then(resolve, reject);
    }).then(function (lib) {
      var node = document.createElement('div');
      node.id = 'image-report';
      node.setAttribute('aria-hidden', 'true');
      node.innerHTML = html;
      document.body.appendChild(node);
      var fonts = (document.fonts && document.fonts.ready)
        ? document.fonts.ready
        : Promise.resolve();
      return fonts.then(function () {
        var width = Math.max(1, node.offsetWidth);
        var height = Math.max(1, node.offsetHeight);
        var ratio = 2;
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
        ratio = Math.max(0.5, Math.min(2, ratio));
        return lib.toPng(node, {
          backgroundColor: '#ffffff',
          pixelRatio: ratio,
          cacheBust: true,
          width: width,
          height: height,
          style: { position: 'static', left: '0', top: '0', margin: '0' }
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
    });
  }

  function show(dataUrl) {
    if (window.BPS && window.BPS.pdf && window.BPS.pdf.previewImage) {
      window.BPS.pdf.previewImage(
        dataUrl,
        'faculty-copy-' + (current ? current.code : 'test') + '.png',
        'Faculty copy'
      );
    } else {
      var link = document.createElement('a');
      link.href = dataUrl;
      link.download = 'faculty-copy-' + (current ? current.code : 'test') + '.png';
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
  }

  function downloadPng() {
    if (!current) {
      return;
    }
    var msg = $('faculty-copy-msg');
    if (msg) {
      msg.hidden = false;
      msg.textContent = 'Building the faculty copy\u2026 this can take a few seconds.';
      msg.setAttribute('data-kind', 'info');
    }
    renderToImage(current.html).then(function (dataUrl) {
      if (msg) {
        msg.textContent = 'Faculty copy ready \u2014 save or share the image.';
        msg.setAttribute('data-kind', 'ok');
      }
      show(dataUrl);
    }).catch(function (error) {
      if (msg) {
        msg.hidden = false;
        msg.textContent = 'Could not build the faculty copy image (' +
          String((error && error.message) || error) + ').';
        msg.setAttribute('data-kind', 'error');
      }
    });
  }

  function downloadPdf() {
    if (!current) {
      return;
    }
    var msg = $('faculty-copy-msg');
    var pv = document.getElementById('print-view');
    if (!pv) {
      return;
    }
    pv.innerHTML = current.html;
    pv.setAttribute('aria-hidden', 'false');
    if (msg) {
      msg.hidden = false;
      msg.textContent = 'Choose “Save as PDF” in the print dialog.';
      msg.setAttribute('data-kind', 'info');
    }
    var cleaned = false;
    function cleanup() {
      if (cleaned) {
        return;
      }
      cleaned = true;
      window.removeEventListener('afterprint', cleanup);
      pv.innerHTML = '';
      pv.setAttribute('aria-hidden', 'true');
    }
    window.addEventListener('afterprint', cleanup);
    window.print();
    window.setTimeout(cleanup, 3000);
  }

  function prepare(dataset) {
    if (!dataset) {
      return;
    }
    var config = dataset.testConfig || {};
    var when = config.createdAt ? new Date(config.createdAt) : new Date();
    var dateText = isNaN(when.getTime()) ? String(config.createdAt || '') : when.toLocaleString();
    current = {
      dataset: dataset,
      code: dataset.testId || '',
      date: dateText,
      html: buildHtml(dataset)
    };

    var panel = $('faculty-copy-panel');
    var meta = $('faculty-copy-meta');
    var msg = $('faculty-copy-msg');
    if (meta) {
      meta.textContent = current.code + ' \u00b7 ' + dateText;
    }
    if (msg) {
      msg.hidden = true;
      msg.textContent = '';
    }
    if (panel) {
      panel.hidden = false;
    }
  }

  function reset() {
    current = null;
    var panel = $('faculty-copy-panel');
    if (panel) {
      panel.hidden = true;
    }
    var msg = $('faculty-copy-msg');
    if (msg) {
      msg.hidden = true;
    }
  }

  function init() {
    var png = $('btn-faculty-png');
    var pdf = $('btn-faculty-pdf');
    if (png) {
      png.addEventListener('click', downloadPng);
    }
    if (pdf) {
      pdf.addEventListener('click', downloadPdf);
    }
    document.addEventListener('bps:test-published', function (event) {
      prepare(event.detail);
    });
    window.BPS = window.BPS || {};
    window.BPS.facultyReport = {
      prepare: prepare,
      reset: reset,
      downloadPng: downloadPng,
      downloadPdf: downloadPdf
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
