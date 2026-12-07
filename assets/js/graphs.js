/* =========================================================
   Biostatistics Practical Simulator — graph module (Modules 4 + 5)
   Builds histogram / bar graph / frequency polygon specs from
   the computed frequency distribution, applies the student's
   customisation settings (titles, fonts, colours, axes,
   appearance) and renders them with the canvas chart engine.
   ========================================================= */

(function () {
  'use strict';

  var GRAPH_KEY = 'bps.graph.v1';
  var DATASET_KEY = 'bps.dataset.v1';

  var DEFAULTS = {
    /* Type */
    type: 'histogram',
    rendered: false,
    /* General (Module 5) */
    title: '',
    xTitle: '',
    yTitle: '',
    font: 'system',
    fontSize: 13,
    background: '#ffffff',
    plotBackground: '#ffffff',
    /* Colours (Module 5) */
    barColor: '#3978c9',
    secondaryColor: '#778397',
    borderColor: '#244c83',
    lineColor: '#244c83',
    markerColor: '#244c83',
    gridColor: '#dce6f3',
    /* Bars / line (Module 4) */
    opacity: 100,
    barWidth: 70,
    dataLabels: false,
    lineWidth: 2.5,
    marker: 'circle',
    markerSize: 6,
    anchors: false,
    /* Axes (Module 5) */
    grid: true,
    xmin: '',
    xmax: '',
    ymin: '',
    ymax: '',
    xtick: '',
    ytick: '',
    rotation: 'auto',
    numFormat: 'auto',
    /* Appearance (Module 5) */
    legend: false,
    margin: 0,
    width: 800,
    height: 450
  };

  var FONTS = {
    system: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    arial: 'Arial, Helvetica, sans-serif',
    georgia: 'Georgia, "Times New Roman", serif',
    times: '"Times New Roman", Times, serif',
    verdana: 'Verdana, Geneva, sans-serif',
    mono: '"Courier New", Courier, monospace'
  };

  var PALETTES = {
    academic: {
      barColor: '#3978c9', secondaryColor: '#778397', borderColor: '#244c83',
      lineColor: '#244c83', markerColor: '#244c83', gridColor: '#dce6f3'
    },
    sky: {
      barColor: '#8dbbf0', secondaryColor: '#3978c9', borderColor: '#244c83',
      lineColor: '#244c83', markerColor: '#244c83', gridColor: '#e8f0fa'
    },
    coral: {
      barColor: '#f05b55', secondaryColor: '#f6a09a', borderColor: '#c8443f',
      lineColor: '#c8443f', markerColor: '#c8443f', gridColor: '#fbe3e1'
    },
    deep: {
      barColor: '#244c83', secondaryColor: '#3978c9', borderColor: '#17233b',
      lineColor: '#17233b', markerColor: '#17233b', gridColor: '#dce6f3'
    },
    slate: {
      barColor: '#778397', secondaryColor: '#3978c9', borderColor: '#17233b',
      lineColor: '#17233b', markerColor: '#17233b', gridColor: '#e2e7ee'
    }
  };

  var state = Object.assign({}, DEFAULTS);

  /* ------------------------- Elements ---------------------- */

  var panel = document.querySelector('[data-step-panel="6"]');
  var emptyState = document.getElementById('graph-empty');
  var notRequired = document.getElementById('graph-not-required');
  var workspace = document.getElementById('graph-workspace');
  var canvas = document.getElementById('graph-canvas');
  var meta = document.getElementById('graph-meta');
  var densityMsg = document.getElementById('graph-density');

  var typeButtons = Array.prototype.slice.call(document
    .querySelectorAll('[data-graph-type]'));
  var paletteButtons = Array.prototype.slice.call(document
    .querySelectorAll('[data-palette]'));

  var fields = {
    /* General */
    title: document.getElementById('gc-title'),
    xTitle: document.getElementById('gc-xtitle'),
    yTitle: document.getElementById('gc-ytitle'),
    font: document.getElementById('gc-font'),
    fontSize: document.getElementById('gc-fontsize'),
    fontSizeVal: document.getElementById('gc-fontsize-val'),
    background: document.getElementById('gc-bgcolor'),
    plotBackground: document.getElementById('gc-plotcolor'),
    /* Colours */
    barColor: document.getElementById('gc-barcolor'),
    secondaryColor: document.getElementById('gc-secondary'),
    borderColor: document.getElementById('gc-bordercolor'),
    lineColor: document.getElementById('gc-linecolor'),
    markerColor: document.getElementById('gc-markercolor'),
    gridColor: document.getElementById('gc-gridcolor'),
    /* Bars */
    opacity: document.getElementById('gc-opacity'),
    opacityVal: document.getElementById('gc-opacity-val'),
    opacityField: document.getElementById('gc-opacity-field'),
    barWidth: document.getElementById('gc-barwidth'),
    barWidthVal: document.getElementById('gc-barwidth-val'),
    barWidthField: document.getElementById('gc-barwidth-field'),
    barsFieldset: document.getElementById('gc-bars'),
    /* Line */
    lineWidth: document.getElementById('gc-linewidth'),
    lineWidthVal: document.getElementById('gc-linewidth-val'),
    marker: document.getElementById('gc-marker'),
    markerSize: document.getElementById('gc-markersize'),
    markerSizeVal: document.getElementById('gc-markersize-val'),
    anchors: document.getElementById('gc-anchors'),
    lineFieldset: document.getElementById('gc-line'),
    /* Axes */
    grid: document.getElementById('gc-grid'),
    xmin: document.getElementById('gc-xmin'),
    xmax: document.getElementById('gc-xmax'),
    ymin: document.getElementById('gc-ymin'),
    ymax: document.getElementById('gc-ymax'),
    xminField: document.getElementById('gc-xmin-field'),
    xmaxField: document.getElementById('gc-xmax-field'),
    xtick: document.getElementById('gc-xtick'),
    xtickField: document.getElementById('gc-xtick-field'),
    ytick: document.getElementById('gc-ytick'),
    rotation: document.getElementById('gc-rotation'),
    numFormat: document.getElementById('gc-numfmt'),
    /* Appearance */
    dataLabels: document.getElementById('gc-datalabels'),
    legend: document.getElementById('gc-legend'),
    margin: document.getElementById('gc-margin'),
    marginVal: document.getElementById('gc-margin-val'),
    width: document.getElementById('gc-width'),
    height: document.getElementById('gc-height')
  };

  /* ------------------------- Helpers ----------------------- */

  function readJSON(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function save() {
    try {
      window.localStorage.setItem(GRAPH_KEY, JSON.stringify(state));
    } catch (err) {
      /* storage unavailable — non-fatal */
    }
    // Let dependent modules (export) know the graph configuration changed
    document.dispatchEvent(new CustomEvent('bps:graph-changed'));
  }

  function num(value) {
    if (value === '' || value === null || value === undefined) {
      return null;
    }
    var n = Number(value);
    return isFinite(n) ? n : null;
  }

  /* --------------------- Control binding -------------------- */

  function applyStateToFields() {
    fields.title.value = state.title;
    fields.xTitle.value = state.xTitle;
    fields.yTitle.value = state.yTitle;
    fields.font.value = state.font;
    fields.fontSize.value = state.fontSize;
    fields.fontSizeVal.textContent = state.fontSize + ' px';
    fields.background.value = state.background;
    fields.plotBackground.value = state.plotBackground;

    fields.barColor.value = state.barColor;
    fields.secondaryColor.value = state.secondaryColor;
    fields.borderColor.value = state.borderColor;
    fields.lineColor.value = state.lineColor;
    fields.markerColor.value = state.markerColor;
    fields.gridColor.value = state.gridColor;

    fields.opacity.value = state.opacity;
    fields.opacityVal.textContent = state.opacity + '%';
    fields.barWidth.value = state.barWidth;
    fields.barWidthVal.textContent = state.barWidth + '%';
    fields.dataLabels.checked = !!state.dataLabels;

    fields.lineWidth.value = state.lineWidth;
    fields.lineWidthVal.textContent = state.lineWidth + ' px';
    fields.marker.value = state.marker;
    fields.markerSize.value = state.markerSize;
    fields.markerSizeVal.textContent = state.markerSize + ' px';
    fields.anchors.checked = !!state.anchors;

    fields.grid.checked = !!state.grid;
    fields.xmin.value = state.xmin;
    fields.xmax.value = state.xmax;
    fields.ymin.value = state.ymin;
    fields.ymax.value = state.ymax;
    fields.xtick.value = state.xtick;
    fields.ytick.value = state.ytick;
    fields.rotation.value = state.rotation;
    fields.numFormat.value = state.numFormat;

    fields.legend.checked = !!state.legend;
    fields.margin.value = state.margin;
    fields.marginVal.textContent = state.margin + ' px';
    fields.width.value = state.width;
    fields.height.value = state.height;
  }

  function applyTypeToUI() {
    var type = state.type;

    typeButtons.forEach(function (btn) {
      var active = btn.getAttribute('data-graph-type') === type;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    var isBars = type === 'histogram' || type === 'bar';
    fields.barsFieldset.hidden = !isBars;
    fields.lineFieldset.hidden = type !== 'polygon';

    // Histogram: opacity. Bar graph: width slider.
    fields.opacityField.hidden = type !== 'histogram';
    fields.barWidthField.hidden = type !== 'bar';

    // Numeric x-axis controls only (bar graphs use categories)
    fields.xminField.hidden = type === 'bar';
    fields.xmaxField.hidden = type === 'bar';
    fields.xtickField.hidden = type === 'bar';
  }

  /* -------------------- Faculty permissions ----------------- */

  function getSettings() {
    if (window.BPS && window.BPS.settings) {
      return window.BPS.settings.get();
    }
    return {
      allowedTypes: ['histogram', 'bar', 'polygon'],
      allowCustomize: true
    };
  }

  function publishedPlots() {
    var ds = readDataset();
    if (ds && ds.testConfig && Array.isArray(ds.testConfig.plots)) {
      return ds.testConfig.plots;
    }
    return null;
  }

  function allowedGraphTypes() {
    var plots = publishedPlots();
    if (plots) {
      return plots;
    }
    var settings = getSettings();
    return Array.isArray(settings.allowedTypes) ? settings.allowedTypes : [];
  }

  function applyPermissions() {
    var settings = getSettings();
    var allowed = allowedGraphTypes();

    typeButtons.forEach(function (btn) {
      btn.hidden = allowed.indexOf(btn.getAttribute('data-graph-type')) === -1;
    });

    // Fall back when the current type is no longer permitted
    if (allowed.length > 0 && allowed.indexOf(state.type) === -1) {
      state.type = allowed[0];
      save();
    }

    var controls = document.getElementById('graph-controls');
    if (controls) {
      controls.hidden = !settings.allowCustomize || allowed.length === 0;
    }

    applyTypeToUI();
  }

  /* --------------------- Spec building --------------------- */

  function readDataset() {
    return readJSON(DATASET_KEY, null);
  }

  function autoXTitle(type) {
    if (type === 'polygon') {
      return 'Class midpoint';
    }
    var ds = readDataset();
    if (ds && ds.xName) {
      return String(ds.xName);
    }
    return 'Class interval';
  }

  function autoYTitle(type, density) {
    if (type === 'histogram' && density) {
      return 'Frequency density';
    }
    return 'Frequency';
  }

  function baseStyle() {
    return {
      grid: !!state.grid,
      gridColor: state.gridColor,
      background: state.background,
      plotBackground: state.plotBackground,
      fontFamily: FONTS[state.font] || FONTS.system,
      fontSize: Math.max(10, Number(state.fontSize) || 13),
      secondaryColor: state.secondaryColor,
      dataLabels: !!state.dataLabels,
      legend: !!state.legend,
      margin: Math.max(0, Number(state.margin) || 0),
      xMin: num(state.xmin),
      xMax: num(state.xmax),
      yMin: num(state.ymin),
      yMax: num(state.ymax),
      xTickStep: num(state.xtick),
      yTickStep: num(state.ytick),
      xRotation: state.rotation,
      numFormat: state.numFormat
    };
  }

  // forcedType lets the PDF session export render any permitted
  // graph type without changing the student's current selection.
  function buildSpec(forcedType) {
    var data = window.BPS.frequency.getData();
    if (!data || !data.rows.length) {
      return null;
    }

    var type = forcedType || state.type;
    var style = baseStyle();
    var i;

    if (type === 'histogram') {
      var bars = [];
      for (i = 0; i < data.bounds.length; i++) {
        bars.push({
          low: data.bounds[i].low,
          high: data.bounds[i].high,
          value: data.frequencies[i]
        });
      }
      var density = window.BPS.charts.isDensity(bars);
      var yTitle = state.yTitle || autoYTitle(type, density);
      style.barColor = state.barColor;
      style.borderColor = state.borderColor;
      style.opacity = state.opacity / 100;
      style.title = state.title;
      style.xTitle = state.xTitle || autoXTitle(type);
      style.yTitle = yTitle;
      style.legendLabel = yTitle;
      return {
        type: 'histogram',
        bars: bars,
        style: style,
        density: density,
        classCount: bars.length,
        total: data.total
      };
    }

    if (type === 'bar') {
      var barYTitle = state.yTitle || autoYTitle(type, false);
      style.barColor = state.barColor;
      style.borderColor = state.borderColor;
      style.barWidth = state.barWidth / 100;
      style.title = state.title;
      style.xTitle = state.xTitle || autoXTitle(type);
      style.yTitle = barYTitle;
      style.legendLabel = barYTitle;
      return {
        type: 'bar',
        categories: data.labels,
        values: data.frequencies,
        style: style,
        classCount: data.labels.length,
        total: data.total
      };
    }

    // Frequency polygon: midpoints vs frequencies (+ optional anchors)
    var points = [];
    for (i = 0; i < data.midpoints.length; i++) {
      points.push({ x: data.midpoints[i], y: data.frequencies[i] });
    }
    if (state.anchors && points.length) {
      var first = data.bounds[0];
      var last = data.bounds[data.bounds.length - 1];
      points.unshift({ x: first.low, y: 0, anchor: true });
      points.push({ x: last.high, y: 0, anchor: true });
    }
    var polyYTitle = state.yTitle || autoYTitle(type, false);
    style.lineColor = state.lineColor;
    style.lineWidth = state.lineWidth;
    style.markerStyle = state.marker;
    style.markerSize = state.markerSize;
    style.markerColor = state.markerColor;
    style.title = state.title;
    style.xTitle = state.xTitle || autoXTitle(type);
    style.yTitle = polyYTitle;
    style.legendLabel = polyYTitle;
    return {
      type: 'polygon',
      points: points,
      style: style,
      classCount: data.midpoints.length,
      total: data.total,
      anchored: !!state.anchors
    };
  }

  /* ------------------------ Rendering ---------------------- */

  var TYPE_NAMES = {
    histogram: 'Histogram',
    bar: 'Bar graph',
    polygon: 'Frequency polygon'
  };

  // Canvas height follows the requested graph dimensions (width x height),
  // scaled to the available container width and clamped to a sane range.
  function applyCanvasSize() {
    var w = canvas.clientWidth;
    if (!(w >= 40)) {
      return;
    }
    var ratio = (Number(state.height) || 450) / (Number(state.width) || 800);
    var h = Math.round(Math.min(640, Math.max(220, w * ratio)));
    canvas.style.height = h + 'px';
  }

  function render() {
    if (!panel || panel.hidden) {
      return;
    }

    var testPlots = publishedPlots();
    if (testPlots && testPlots.length === 0) {
      emptyState.hidden = true;
      workspace.hidden = true;
      if (notRequired) {
        notRequired.hidden = false;
      }
      if (state.rendered) {
        state.rendered = false;
        save();
      }
      return;
    }
    if (notRequired) {
      notRequired.hidden = true;
    }

    var data = window.BPS.frequency.getData();
    var hasData = !!data && !!data.rows.length;

    emptyState.hidden = hasData;
    workspace.hidden = !hasData;
    if (!hasData) {
      return;
    }

    var spec = buildSpec();
    if (!spec) {
      return;
    }

    // Dynamic placeholders: show what "Auto" will use
    fields.xTitle.placeholder = 'Auto: ' + autoXTitle(spec.type);
    var density = spec.type === 'histogram' && spec.density;
    fields.yTitle.placeholder = 'Auto: ' + autoYTitle(spec.type, density);

    applyCanvasSize();

    var result = window.BPS.charts.render(canvas, spec, {
      width: canvas.clientWidth,
      height: canvas.clientHeight,
      pixelRatio: window.devicePixelRatio || 1
    });

    if (!result) {
      return;
    }

    state.rendered = true;
    save();

    // Unequal widths notice — histogram only
    densityMsg.hidden = !(spec.type === 'histogram' && spec.density);

    var yLabel = result.density ? 'frequency density' : 'frequency';
    var bits = [
      TYPE_NAMES[spec.type],
      spec.classCount + (spec.classCount === 1 ? ' class' : ' classes'),
      spec.total + ' observations',
      'Y: ' + yLabel
    ];
    if (spec.type === 'polygon') {
      bits.push(spec.anchored ? 'with zero anchors' : 'midpoints only');
    }
    meta.textContent = bits.join(' \u00b7 ');

    canvas.setAttribute('aria-label',
      (state.title ? state.title + '. ' : '') +
      TYPE_NAMES[spec.type] + ' of the frequency distribution, ' +
      spec.classCount + ' classes, ' + spec.total + ' observations.');
  }

  /* ------------------------ Events ------------------------- */

  function bindField(el, key, transform, labelEl, labelFmt) {
    if (!el) {
      return;
    }
    var eventName = el.type === 'checkbox' || el.type === 'color' ||
      el.tagName === 'SELECT' ? 'change' : 'input';
    el.addEventListener(eventName, function () {
      state[key] = transform ? transform(el.value, el) : el.value;
      if (labelEl && labelFmt) {
        labelEl.textContent = labelFmt(state[key]);
      }
      save();
      render();
    });
  }

  function bindEvents() {
    typeButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.type = btn.getAttribute('data-graph-type');
        save();
        applyTypeToUI();
        render();
      });
    });

    /* General */
    bindField(fields.title, 'title');
    bindField(fields.xTitle, 'xTitle');
    bindField(fields.yTitle, 'yTitle');
    bindField(fields.font, 'font');
    bindField(fields.fontSize, 'fontSize', function (v) { return Number(v); },
      fields.fontSizeVal, function (v) { return v + ' px'; });
    bindField(fields.background, 'background');
    bindField(fields.plotBackground, 'plotBackground');

    /* Colours */
    bindField(fields.barColor, 'barColor');
    bindField(fields.secondaryColor, 'secondaryColor');
    bindField(fields.borderColor, 'borderColor');
    bindField(fields.lineColor, 'lineColor');
    bindField(fields.markerColor, 'markerColor');
    bindField(fields.gridColor, 'gridColor');

    /* Bars */
    bindField(fields.opacity, 'opacity', function (v) { return Number(v); },
      fields.opacityVal, function (v) { return v + '%'; });
    bindField(fields.barWidth, 'barWidth', function (v) { return Number(v); },
      fields.barWidthVal, function (v) { return v + '%'; });
    bindField(fields.dataLabels, 'dataLabels', function (v, el) { return el.checked; });

    /* Line */
    bindField(fields.lineWidth, 'lineWidth', function (v) { return Number(v); },
      fields.lineWidthVal, function (v) { return v + ' px'; });
    bindField(fields.marker, 'marker');
    bindField(fields.markerSize, 'markerSize', function (v) { return Number(v); },
      fields.markerSizeVal, function (v) { return v + ' px'; });
    bindField(fields.anchors, 'anchors', function (v, el) { return el.checked; });

    /* Axes */
    bindField(fields.grid, 'grid', function (v, el) { return el.checked; });
    bindField(fields.xmin, 'xmin');
    bindField(fields.xmax, 'xmax');
    bindField(fields.ymin, 'ymin');
    bindField(fields.ymax, 'ymax');
    bindField(fields.xtick, 'xtick');
    bindField(fields.ytick, 'ytick');
    bindField(fields.rotation, 'rotation');
    bindField(fields.numFormat, 'numFormat');

    /* Appearance */
    bindField(fields.legend, 'legend', function (v, el) { return el.checked; });
    bindField(fields.margin, 'margin', function (v) { return Number(v); },
      fields.marginVal, function (v) { return v + ' px'; });
    bindField(fields.width, 'width', function (v) { return Number(v) || 800; });
    bindField(fields.height, 'height', function (v) { return Number(v) || 450; });

    /* Palettes */
    paletteButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var palette = PALETTES[btn.getAttribute('data-palette')];
        if (!palette) {
          return;
        }
        Object.keys(palette).forEach(function (key) {
          state[key] = palette[key];
        });
        save();
        applyStateToFields();
        render();
      });
    });

    // Data changes
    document.addEventListener('bps:intervals-changed', function () {
      state.rendered = false;
      render();
    });
    document.addEventListener('bps:dataset-published', function () {
      state.rendered = false;
      render();
    });

    // Faculty permissions (Module 7)
    document.addEventListener('bps:settings-changed', function () {
      applyPermissions();
      render();
    });

    // A new practical exercise restores default appearance
    document.addEventListener('bps:new-exercise', function () {
      state = Object.assign({}, DEFAULTS);
      save();
      applyStateToFields();
      applyPermissions();
      render();
    });

    // Re-render when the panel becomes visible (mode switch / step jump)
    if (window.MutationObserver && panel) {
      new MutationObserver(function () {
        render();
      }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
    }

    // Re-render on resize so the canvas tracks the viewport
    var resizePending = false;
    window.addEventListener('resize', function () {
      if (resizePending) {
        return;
      }
      resizePending = true;
      window.requestAnimationFrame(function () {
        resizePending = false;
        render();
      });
    });
  }

  /* ---------------------- Initialisation -------------------- */

  function init() {
    var saved = readJSON(GRAPH_KEY, null);
    if (saved && typeof saved === 'object') {
      Object.keys(DEFAULTS).forEach(function (key) {
        if (saved[key] !== undefined) {
          state[key] = saved[key];
        }
      });
    }
    if (state.type !== 'histogram' && state.type !== 'bar' && state.type !== 'polygon') {
      state.type = 'histogram';
    }
    if (!FONTS[state.font]) {
      state.font = 'system';
    }

    applyStateToFields();
    applyPermissions();
    bindEvents();
    render();
  }

  /* ---------------------- Shared API ------------------------ */

  // Lets the export module re-render this exact graph at any size.
  window.BPS = window.BPS || {};
  window.BPS.graphs = {
    getSpec: buildSpec,
    getSpecFor: function (type) {
      return buildSpec(type);
    },
    hasRendered: function () {
      return !!state.rendered;
    },
    getDims: function () {
      return { width: state.width, height: state.height };
    },
    getTypeName: function () {
      return TYPE_NAMES[state.type] || 'Histogram';
    },
    getTypeSlug: function () {
      if (state.type === 'bar') {
        return 'bar-graph';
      }
      if (state.type === 'polygon') {
        return 'frequency-polygon';
      }
      return 'histogram';
    }
  };

  init();
})();
