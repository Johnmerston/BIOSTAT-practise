/* =========================================================
   Biostatistics Practical Simulator — chart engine
   Lightweight canvas renderer for histograms, bar graphs and
   frequency polygons. No external charting library; renders
   to any canvas size so the same code path serves the screen
   and the high-resolution PNG export.
   ========================================================= */

(function () {
  'use strict';

  var FONT_STACK = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

  var DEFAULT_STYLE = {
    background: '#ffffff',
    plotBackground: '#ffffff',
    grid: true,
    gridColor: '#dce6f3',
    axisColor: '#778397',
    labelColor: '#778397',
    titleColor: '#17233b',
    fontFamily: FONT_STACK,
    fontSize: 13,
    title: '',
    xTitle: '',
    yTitle: '',
    xMin: null,       // null / '' = automatic
    xMax: null,
    yMin: null,
    yMax: null,
    xTickStep: null,  // manual tick interval (numeric x axes)
    yTickStep: null,  // manual tick interval (y axis)
    xRotation: 'auto', // auto | 0 | 45 | 90
    numFormat: 'auto', // auto | int | 1dp | 2dp
    legend: false,
    legendLabel: '',
    margin: 0,         // extra padding on every side (px)
    barColor: '#3978c9',
    secondaryColor: '#778397',
    borderColor: '#244c83',
    opacity: 1,
    barWidth: 0.7,    // fraction of the category slot (bar graph)
    dataLabels: false,
    lineColor: '#244c83',
    lineWidth: 2.5,
    markerStyle: 'circle', // circle | square | diamond | none
    markerSize: 6,
    markerColor: null  // null = follow lineColor
  };

  /* ------------------------ Helpers ------------------------- */

  function merge(base, extra) {
    var out = {};
    Object.keys(base).forEach(function (key) {
      out[key] = base[key];
    });
    Object.keys(extra || {}).forEach(function (key) {
      if (extra[key] !== undefined) {
        out[key] = extra[key];
      }
    });
    return out;
  }

  // Classic "nice number" algorithm for axis ticks
  function niceNum(range, round) {
    if (!(range > 0)) {
      return 1;
    }
    var exponent = Math.floor(Math.log(range) / Math.LN10);
    var fraction = range / Math.pow(10, exponent);
    var nice;
    if (round) {
      if (fraction < 1.5) nice = 1;
      else if (fraction < 3) nice = 2;
      else if (fraction < 7) nice = 5;
      else nice = 10;
    } else {
      if (fraction <= 1) nice = 1;
      else if (fraction <= 2) nice = 2;
      else if (fraction <= 5) nice = 5;
      else nice = 10;
    }
    return nice * Math.pow(10, exponent);
  }

  function fmtNum(value, format) {
    if (!isFinite(value)) {
      return '';
    }
    if (format === 'int') {
      return String(Math.round(value));
    }
    if (format === '1dp') {
      return value.toFixed(1);
    }
    if (format === '2dp') {
      return value.toFixed(2);
    }
    if (value === 0) {
      return '0';
    }
    if (Number.isInteger(value)) {
      return String(value);
    }
    if (Math.abs(value) >= 1000) {
      return String(Number(value.toPrecision(6)));
    }
    return String(Number(value.toPrecision(4)));
  }

  function limitOf(value) {
    if (value === null || value === undefined || value === '') {
      return null;
    }
    var n = Number(value);
    return isFinite(n) ? n : null;
  }

  // Unequal class widths require frequency density on a histogram
  function isDensity(bars) {
    if (!bars || bars.length < 2) {
      return false;
    }
    var first = bars[0].high - bars[0].low;
    for (var i = 1; i < bars.length; i++) {
      var width = bars[i].high - bars[i].low;
      if (Math.abs(width - first) > 1e-9 * Math.max(1, Math.abs(first))) {
        return true;
      }
    }
    return false;
  }

  // Keep every n-th entry, always retaining the first and last
  function subsample(items, keepEvery) {
    if (keepEvery <= 1 || items.length <= 2) {
      return items;
    }
    var out = [];
    for (var i = 0; i < items.length; i++) {
      if (i % keepEvery === 0) {
        out.push(items[i]);
      }
    }
    if (out[out.length - 1] !== items[items.length - 1]) {
      out.push(items[items.length - 1]);
    }
    return out;
  }

  /* --------------------- Scale building ---------------------- */

  // Y axis: nice ticks from min (default 0) up through the data.
  // max may be null (automatic) or a faculty/student override.
  // forcedStep (Phase 7) pins the tick interval when provided.
  function buildYScale(min, max, dataMax, target, forcedStep) {
    var step;
    if (forcedStep > 0) {
      step = forcedStep;
      if (max === null) {
        if (!(dataMax > 0)) {
          dataMax = 1;
        }
        max = Math.ceil((dataMax * 0.999999) / step) * step;
        if (!(max > min)) {
          max = min + step;
        }
      }
    } else if (max === null) {
      if (!(dataMax > 0)) {
        dataMax = 1;
      }
      step = niceNum(dataMax / (target - 1), true);
      max = Math.ceil((dataMax * 1.05) / step) * step;
      if (!(max > min)) {
        max = min + step;
      }
    } else {
      step = niceNum(Math.max(max - min, 1e-9) / (target - 1), true);
      if (!(max > min)) {
        max = min + 1;
      }
    }

    var ticks = [];
    var start = Math.ceil(min / step - 1e-9) * step;
    var count = Math.floor((max - start) / step + 1e-9);
    if (count > 60) {
      count = 60;
    }
    for (var i = 0; i <= count; i++) {
      ticks.push({
        value: Number((start + i * step).toPrecision(12)),
        pos: null // pixel position filled in later
      });
    }
    return { min: min, max: max, ticks: ticks, step: step };
  }

  /* ------------------------ Rendering ------------------------ */

  function render(canvas, spec, opts) {
    opts = opts || {};
    if (!canvas || typeof canvas.getContext !== 'function') {
      return null;
    }

    var style = merge(DEFAULT_STYLE, spec.style || {});
    var fmt = style.numFormat;
    var dpr = opts.pixelRatio || window.devicePixelRatio || 1;
    var width = opts.width || canvas.clientWidth;
    var height = opts.height || canvas.clientHeight;
    if (!(width >= 40) || !(height >= 40)) {
      return null; // hidden or not laid out yet — caller re-renders when visible
    }

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = style.background;
    ctx.fillRect(0, 0, width, height);

    var type = spec.type === 'bar' || spec.type === 'polygon' ? spec.type : 'histogram';
    var extraMargin = Math.max(0, Number(style.margin) || 0);
    var i;

    /* ---- Gather series values and x-axis candidates ---- */

    var values = [];
    var xCandidates = [];   // { value, label }
    var density = false;
    var bars = spec.bars || null;
    var points = spec.points || null;
    var categories = spec.categories || null;

    if (type === 'histogram') {
      if (!bars || !bars.length) {
        return null;
      }
      density = isDensity(bars);
      for (i = 0; i < bars.length; i++) {
        var classWidth = bars[i].high - bars[i].low;
        values.push(density ? bars[i].value / classWidth : bars[i].value);
        xCandidates.push({ value: bars[i].low, label: fmtNum(bars[i].low, fmt) });
      }
      xCandidates.push({
        value: bars[bars.length - 1].high,
        label: fmtNum(bars[bars.length - 1].high, fmt)
      });
    } else if (type === 'bar') {
      if (!categories || !categories.length) {
        return null;
      }
      for (i = 0; i < categories.length; i++) {
        values.push(Number(spec.values[i]) || 0);
        xCandidates.push({ value: i, label: String(categories[i]) });
      }
    } else {
      if (!points || !points.length) {
        return null;
      }
      for (i = 0; i < points.length; i++) {
        values.push(Number(points[i].y) || 0);
        if (!points[i].anchor) {
          xCandidates.push({
            value: Number(points[i].x),
            label: fmtNum(Number(points[i].x), fmt)
          });
        }
      }
      if (!xCandidates.length) {
        for (i = 0; i < points.length; i++) {
          xCandidates.push({
            value: Number(points[i].x),
            label: fmtNum(Number(points[i].x), fmt)
          });
        }
      }
    }

    /* ---- Domains ---- */

    var dataMax = 0;
    for (i = 0; i < values.length; i++) {
      if (values[i] > dataMax) {
        dataMax = values[i];
      }
    }

    var yMin = limitOf(style.yMin);
    if (yMin === null) {
      yMin = 0;
    }
    var yMax = limitOf(style.yMax);
    var labelHeadroom = style.dataLabels ? 1.15 : 1.05;
    var yScale = buildYScale(yMin, yMax, dataMax * labelHeadroom, 6,
      limitOf(style.yTickStep));

    var xMin = limitOf(style.xMin);
    var xMax = limitOf(style.xMax);
    var categorical = type === 'bar';

    if (type === 'histogram') {
      if (xMin === null) xMin = bars[0].low;
      if (xMax === null) xMax = bars[bars.length - 1].high;
    } else if (type === 'polygon') {
      var lo = Infinity;
      var hi = -Infinity;
      for (i = 0; i < points.length; i++) {
        var px = Number(points[i].x);
        if (px < lo) lo = px;
        if (px > hi) hi = px;
      }
      if (!(hi > lo)) {
        lo -= 0.5;
        hi += 0.5;
      } else {
        var pad = (hi - lo) * 0.05;
        lo -= pad;
        hi += pad;
      }
      if (xMin === null) xMin = lo;
      if (xMax === null) xMax = hi;
    } else {
      xMin = 0;
      xMax = categories.length;
    }
    if (!(xMax > xMin)) {
      xMax = xMin + 1;
    }

    // Phase 7: manual tick interval on numeric x axes
    var xStep = limitOf(style.xTickStep);
    if (!categorical && xStep > 0) {
      var manual = [];
      var firstMult = Math.ceil(xMin / xStep - 1e-9);
      var lastMult = Math.floor(xMax / xStep + 1e-9);
      for (var m = firstMult; m <= lastMult && manual.length <= 200; m++) {
        var mv = Number((m * xStep).toPrecision(12));
        manual.push({ value: mv, label: fmtNum(mv, fmt) });
      }
      if (manual.length >= 2) {
        xCandidates = manual;
      }
    }

    /* ---- Y labels & left margin ---- */

    var tickFont = style.fontSize + 'px ' + style.fontFamily;
    ctx.font = tickFont;
    yScale.ticks.forEach(function (tick) {
      tick.label = fmtNum(tick.value, fmt);
    });
    var yLabelWidth = 0;
    yScale.ticks.forEach(function (tick) {
      yLabelWidth = Math.max(yLabelWidth, ctx.measureText(tick.label).width);
    });

    var right = 14 + extraMargin;
    var yTitleSpace = style.yTitle ? style.fontSize + 10 : 0;
    var left = yLabelWidth + 10 + yTitleSpace + extraMargin;
    var top = (style.title ? Math.round(style.fontSize * 0.8) + 16 : 10) + extraMargin;

    /* ---- X ticks: fit labels to the available width ---- */

    var plotW = width - left - right;
    if (plotW < 40) {
      plotW = 40;
    }

    // Numeric axes: never crowd — subsample boundaries/midpoints first
    if (!categorical && xCandidates.length > 3) {
      var maxTicks = Math.max(3, Math.floor(plotW / 46));
      xCandidates = subsample(xCandidates, Math.ceil(xCandidates.length / maxTicks));
    }

    // Measure the widest x label to decide rotation / further subsampling
    var xLabelWidth = 0;
    xCandidates.forEach(function (tick) {
      xLabelWidth = Math.max(xLabelWidth, ctx.measureText(tick.label).width);
    });

    var slots = categorical ? xCandidates.length : Math.max(1, xCandidates.length - 1);
    var perSlot = plotW / slots;

    // Phase 7: rotation modes — auto (rotate only when crowded), or forced
    var rotMode = String(style.xRotation === undefined ? 'auto' : style.xRotation);
    var rotateX = false;
    var rotDeg = 0;
    if (rotMode === '45' || rotMode === '90') {
      rotateX = true;
      rotDeg = Number(rotMode);
    } else if (rotMode === '0') {
      rotateX = false;
    } else if (xLabelWidth + 8 > perSlot) {
      rotateX = true;
      rotDeg = 45;
    }

    if (rotateX) {
      var footprint = rotDeg === 90
        ? style.fontSize + 8
        : xLabelWidth * 0.72 + 8;
      if (footprint > perSlot) {
        var keepEvery = Math.ceil(footprint / perSlot);
        xCandidates = subsample(xCandidates, keepEvery);
        perSlot = categorical
          ? plotW / xCandidates.length
          : plotW / Math.max(1, xCandidates.length - 1);
      }
    } else {
      // Forced horizontal: subsample until the labels fit
      var guard = 0;
      while (xCandidates.length > 2 && xLabelWidth + 8 > perSlot) {
        xCandidates = subsample(xCandidates, 2);
        perSlot = categorical
          ? plotW / xCandidates.length
          : plotW / Math.max(1, xCandidates.length - 1);
        guard++;
        if (guard > 40) {
          break;
        }
      }
    }

    var bottomBase = 20;
    if (rotateX) {
      bottomBase = rotDeg === 90 ? xLabelWidth + 24 : xLabelWidth * 0.72 + 22;
    }
    // The x-title needs room for its own ascent below the axis labels
    var xTitleSpace = style.xTitle
      ? Math.max(20, Math.ceil(style.fontSize * 1.8))
      : 0;
    var bottom = bottomBase + xTitleSpace + extraMargin;

    var box = {
      l: left,
      t: top,
      r: width - right,
      b: height - bottom
    };
    var plotWidth = box.r - box.l;
    var plotHeight = box.b - box.t;
    if (plotWidth < 30 || plotHeight < 30) {
      return null;
    }

    /* ---- Scale functions ---- */

    function sx(value) {
      return box.l + ((value - xMin) / (xMax - xMin)) * plotWidth;
    }
    function sy(value) {
      return box.b - ((value - yScale.min) / (yScale.max - yScale.min)) * plotHeight;
    }

    // Final pixel positions for ticks
    yScale.ticks.forEach(function (tick) {
      tick.pos = sy(tick.value);
    });
    var slotWidth = categorical ? plotWidth / xCandidates.length : 0;
    xCandidates.forEach(function (tick, index) {
      tick.pos = categorical
        ? box.l + (index + 0.5) * slotWidth
        : sx(tick.value);
    });

    /* ---- Frame: plot background, grid, axes, labels, titles ---- */

    ctx.fillStyle = style.plotBackground;
    ctx.fillRect(box.l, box.t, plotWidth, plotHeight);

    if (style.grid) {
      ctx.strokeStyle = style.gridColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      yScale.ticks.forEach(function (tick) {
        var y = Math.round(tick.pos) + 0.5;
        ctx.moveTo(box.l, y);
        ctx.lineTo(box.r, y);
      });
      if (!categorical) {
        xCandidates.forEach(function (tick) {
          var x = Math.round(tick.pos) + 0.5;
          ctx.moveTo(x, box.t);
          ctx.lineTo(x, box.b);
        });
      }
      ctx.stroke();
    }

    ctx.strokeStyle = style.axisColor;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(Math.round(box.l) + 0.5, box.t);
    ctx.lineTo(Math.round(box.l) + 0.5, Math.round(box.b) + 0.5);
    ctx.lineTo(box.r, Math.round(box.b) + 0.5);
    ctx.stroke();

    ctx.fillStyle = style.labelColor;
    ctx.font = tickFont;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    yScale.ticks.forEach(function (tick) {
      ctx.fillText(tick.label, box.l - 6, tick.pos);
      ctx.beginPath();
      ctx.moveTo(box.l - 4, Math.round(tick.pos) + 0.5);
      ctx.lineTo(box.l, Math.round(tick.pos) + 0.5);
      ctx.stroke();
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    xCandidates.forEach(function (tick) {
      ctx.beginPath();
      ctx.moveTo(Math.round(tick.pos) + 0.5, box.b);
      ctx.lineTo(Math.round(tick.pos) + 0.5, box.b + 4);
      ctx.stroke();

      if (rotateX) {
        ctx.save();
        ctx.translate(tick.pos, box.b + 6);
        ctx.rotate(-rotDeg * Math.PI / 180);
        if (rotDeg === 90) {
          // Vertical labels hang below the axis, reading bottom-to-top
          ctx.textAlign = 'right';
          ctx.textBaseline = 'alphabetic';
        } else {
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
        }
        ctx.fillText(tick.label, 0, 0);
        ctx.restore();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
      } else {
        ctx.fillText(tick.label, tick.pos, box.b + 7);
      }
    });

    if (style.xTitle) {
      ctx.fillStyle = style.labelColor;
      ctx.font = '600 ' + style.fontSize + 'px ' + style.fontFamily;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      var xm = ctx.measureText(style.xTitle);
      var xDesc = xm.actualBoundingBoxDescent || style.fontSize * 0.2;
      // Keep the descenders at least 6px clear of the canvas edge
      ctx.fillText(style.xTitle, box.l + plotWidth / 2,
        height - xDesc - 6 - extraMargin);
    }
    if (style.yTitle) {
      ctx.save();
      ctx.font = '600 ' + style.fontSize + 'px ' + style.fontFamily;
      var ym = ctx.measureText(style.yTitle);
      var yAsc = ym.actualBoundingBoxAscent || style.fontSize * 0.8;
      var yDesc = ym.actualBoundingBoxDescent || style.fontSize * 0.2;
      // Centre the rotated title inside the reserved band [0, yTitleSpace]
      var yBase = (yTitleSpace + yAsc - yDesc) / 2 + extraMargin / 2;
      ctx.translate(yBase, box.t + plotHeight / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(style.yTitle, 0, 0);
      ctx.restore();
    }
    if (style.title) {
      ctx.fillStyle = style.titleColor;
      ctx.font = '600 ' + (style.fontSize + 2) + 'px ' + style.fontFamily;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(style.title, box.l + plotWidth / 2, top - 8);
    }

    /* ---- Series (clipped to the plot area) ---- */

    ctx.save();
    ctx.beginPath();
    ctx.rect(box.l, box.t, plotWidth, plotHeight);
    ctx.clip();

    var baseValue = Math.max(yScale.min, 0);

    if (type === 'histogram' || type === 'bar') {
      ctx.globalAlpha = type === 'histogram'
        ? Math.min(1, Math.max(0.05, Number(style.opacity) || 1))
        : 1;
      ctx.fillStyle = style.barColor;

      var rects = [];
      for (i = 0; i < values.length; i++) {
        var x0;
        var x1;
        if (type === 'histogram') {
          x0 = sx(bars[i].low);
          x1 = sx(bars[i].high);
        } else {
          var barPx = slotWidth * Math.min(1, Math.max(0.1, Number(style.barWidth) || 0.7));
          var center = box.l + (i + 0.5) * slotWidth;
          x0 = center - barPx / 2;
          x1 = center + barPx / 2;
        }
        var topY = sy(values[i]);
        var baseY = sy(baseValue);
        var rectY = Math.min(topY, baseY);
        var rectH = Math.abs(baseY - topY);
        if (rectH > 0 && x1 > x0) {
          rects.push({ x: x0, y: rectY, w: x1 - x0, h: rectH });
          ctx.fillRect(x0, rectY, x1 - x0, rectH);
        }
      }

      ctx.globalAlpha = 1;
      ctx.strokeStyle = style.borderColor;
      ctx.lineWidth = 1;
      rects.forEach(function (rect) {
        ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);
      });

      if (style.dataLabels) {
        ctx.fillStyle = style.secondaryColor;
        ctx.font = '600 ' + (style.fontSize - 1) + 'px ' + style.fontFamily;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        for (i = 0; i < values.length; i++) {
          var labelY = sy(values[i]) - 5;
          if (labelY > box.t + 10) {
            var cx = type === 'histogram'
              ? (sx(bars[i].low) + sx(bars[i].high)) / 2
              : box.l + (i + 0.5) * slotWidth;
            ctx.fillText(fmtNum(values[i], fmt), cx, labelY);
          }
        }
      }
    } else {
      // Frequency polygon
      ctx.strokeStyle = style.lineColor;
      ctx.lineWidth = Math.max(1, Number(style.lineWidth) || 2.5);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      if (points.length > 1) {
        ctx.beginPath();
        for (i = 0; i < points.length; i++) {
          var mx = sx(Number(points[i].x));
          var my = sy(Number(points[i].y));
          if (i === 0) {
            ctx.moveTo(mx, my);
          } else {
            ctx.lineTo(mx, my);
          }
        }
        ctx.stroke();
      }

      var marker = style.markerStyle || 'circle';
      if (marker !== 'none') {
        var size = Math.max(2, Number(style.markerSize) || 6);
        var half = size / 2;
        var markerFill = style.markerColor || style.lineColor;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        for (i = 0; i < points.length; i++) {
          // Zero-frequency anchors use the secondary colour
          ctx.fillStyle = points[i].anchor
            ? (style.secondaryColor || markerFill)
            : markerFill;
          var ox = sx(Number(points[i].x));
          var oy = sy(Number(points[i].y));
          ctx.beginPath();
          if (marker === 'square') {
            ctx.rect(ox - half, oy - half, size, size);
          } else if (marker === 'diamond') {
            ctx.moveTo(ox, oy - half);
            ctx.lineTo(ox + half, oy);
            ctx.lineTo(ox, oy + half);
            ctx.lineTo(ox - half, oy);
            ctx.closePath();
          } else {
            ctx.arc(ox, oy, half, 0, Math.PI * 2);
          }
          ctx.fill();
          ctx.stroke();
        }
      }

      if (style.dataLabels) {
        ctx.fillStyle = style.secondaryColor;
        ctx.font = '600 ' + (style.fontSize - 1) + 'px ' + style.fontFamily;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        for (i = 0; i < points.length; i++) {
          if (points[i].anchor) {
            continue;
          }
          var lx = sx(Number(points[i].x));
          var ly = sy(Number(points[i].y)) - 8;
          if (ly > box.t + 10) {
            ctx.fillText(fmtNum(Number(points[i].y), fmt), lx, ly);
          }
        }
      }
    }

    ctx.restore();
    ctx.globalAlpha = 1;

    /* ---- Legend (drawn on top, inside the plot area) ---- */

    if (style.legend) {
      var legendText = style.legendLabel || style.yTitle || '';
      if (legendText) {
        ctx.font = style.fontSize + 'px ' + style.fontFamily;
        var textW = ctx.measureText(legendText).width;
        var padX = 8;
        var swatch = 14;
        var gap = 7;
        var legendW = padX + swatch + gap + textW + padX;
        var legendH = style.fontSize + 12;
        var legendX = box.l + 10;
        var legendY = box.t + 10;

        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.strokeStyle = '#c9ddf3';
        ctx.lineWidth = 1;
        ctx.fillRect(legendX, legendY, legendW, legendH);
        ctx.strokeRect(legendX + 0.5, legendY + 0.5, legendW, legendH);

        var swatchColor = type === 'polygon' ? style.lineColor : style.barColor;
        ctx.fillStyle = swatchColor;
        ctx.fillRect(legendX + padX, legendY + (legendH - swatch) / 2, swatch, swatch);
        ctx.strokeStyle = 'rgba(23, 35, 59, 0.18)';
        ctx.strokeRect(legendX + padX + 0.5, legendY + (legendH - swatch) / 2 + 0.5, swatch, swatch);

        ctx.fillStyle = style.labelColor;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(legendText, legendX + padX + swatch + gap, legendY + legendH / 2 + 1);
      }
    }

    return {
      type: type,
      density: density,
      yMin: yScale.min,
      yMax: yScale.max,
      xMin: xMin,
      xMax: xMax,
      xTickCount: xCandidates.length,
      yTickCount: yScale.ticks.length,
      pointCount: points ? points.length : 0
    };
  }

  /* ---------------------- Shared API ------------------------- */

  window.BPS = window.BPS || {};
  window.BPS.charts = {
    render: render,
    isDensity: isDensity
  };
})();
