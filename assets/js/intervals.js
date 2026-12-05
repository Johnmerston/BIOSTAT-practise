/* =========================================================
   Biostatistics Practical Simulator — intervals module
   Inclusive / exclusive class interval construction with
   editing, add/remove and structural validation (Module 3).
   ========================================================= */

(function () {
  'use strict';

  var IV_KEY = 'bps.intervals.v1';
  var DATASET_KEY = 'bps.dataset.v1';

  var state = { method: 'inclusive', rows: [], built: false };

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

  function writeJSON(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      return false;
    }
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

  function fmt(value) {
    if (Number.isInteger(value)) {
      return String(value);
    }
    return String(Number(value.toFixed(6)));
  }

  function getDataset() {
    var ds = readJSON(DATASET_KEY, null);
    if (!ds || !Array.isArray(ds.x) || ds.x.length === 0) {
      return null;
    }
    return ds;
  }

  function getSettings() {
    if (window.BPS && window.BPS.settings) {
      return window.BPS.settings.get();
    }
    var stored = readJSON('bps.settings.v1', null) || {};
    return {
      allowedMethods: stored.allowedMethods || 'both',
      allowAddRemove: stored.allowAddRemove !== false
    };
  }

  function save() {
    writeJSON(IV_KEY, state);
  }

  function notify() {
    document.dispatchEvent(new CustomEvent('bps:intervals-changed'));
  }

  /* -------------------- Structural checks --------------------- */

  function structureErrors() {
    var errors = [];
    var rows = state.rows;
    var method = state.method;

    rows.forEach(function (row, index) {
      if (!isFinite(row.lower) || !isFinite(row.upper)) {
        errors.push('Interval ' + (index + 1) + ' has an empty limit.');
      } else if (!(row.lower < row.upper)) {
        errors.push('Interval ' + (index + 1) + ': the lower limit must be less than the upper limit.');
      }
    });

    for (var i = 0; i < rows.length - 1; i++) {
      var current = rows[i];
      var next = rows[i + 1];
      if (method === 'exclusive') {
        if (next.lower < current.upper) {
          errors.push('Intervals ' + (i + 1) + ' and ' + (i + 2) +
            ' overlap — exclusive classes must not repeat a limit.');
        }
      } else {
        if (next.lower <= current.upper) {
          errors.push('Intervals ' + (i + 1) + ' and ' + (i + 2) +
            ' overlap — inclusive classes must not repeat a limit.');
        }
      }
    }

    return errors;
  }

  /* ------------------------ Rendering ------------------------- */

  function renderMethodAvailability() {
    var settings = getSettings();
    var inclusiveRadio = document.querySelector('input[name="interval-method"][value="inclusive"]');
    var exclusiveRadio = document.querySelector('input[name="interval-method"][value="exclusive"]');

    inclusiveRadio.disabled = settings.allowedMethods === 'exclusive';
    exclusiveRadio.disabled = settings.allowedMethods === 'inclusive';

    if (exclusiveRadio.disabled && state.method === 'exclusive') {
      state.method = 'inclusive';
      inclusiveRadio.checked = true;
      clearIntervals('');
    }
    if (inclusiveRadio.disabled && state.method === 'inclusive') {
      state.method = 'exclusive';
      exclusiveRadio.checked = true;
      clearIntervals('');
    }
  }

  function renderBuilderAvailability() {
    var settings = getSettings();
    var hasDataset = !!getDataset();

    // With add/remove withheld, the set is fixed once generated
    // (students can still enter limits before the first build)
    $('iv-builder').hidden = !(settings.allowAddRemove || !state.built);

    $('iv-new-lower').disabled = !hasDataset;
    $('iv-new-upper').disabled = !hasDataset;
    $('btn-iv-add').disabled = !hasDataset;
    $('btn-iv-build').disabled = !hasDataset || state.rows.length === 0;

    if (!hasDataset) {
      message($('iv-status'), 'Waiting for a dataset — intervals count frequencies from it.', 'info');
    } else if ($('iv-status').textContent === 'Waiting for a dataset — intervals count frequencies from it.') {
      message($('iv-status'), '');
    }
  }

  function renderKHint() {
    var hint = $('iv-khint');
    var rawK = $('in-k').value.trim();
    var k = Number(rawK);
    if (rawK === '' || !Number.isFinite(k) || k < 1) {
      message(hint, '');
      return;
    }
    var planned = Math.round(k);
    var have = state.rows.length;
    if (have === planned) {
      message(hint, 'You planned ' + planned + ' interval' + (planned === 1 ? '' : 's') +
        ' — you have ' + have + '.', 'ok');
    } else {
      message(hint, 'You planned ' + planned + ' interval' + (planned === 1 ? '' : 's') +
        ' — you have ' + have + '.', 'info');
    }
  }

  function renderRows() {
    var list = $('iv-list');
    var settings = getSettings();

    if (state.rows.length === 0) {
      list.hidden = true;
      list.innerHTML = '';
      renderKHint();
      renderBuilderAvailability();
      return;
    }

    var html = '';
    state.rows.forEach(function (row, index) {
      html += '<div class="iv-row" data-index="' + index + '">';
      html += '<span class="iv-num">' + (index + 1) + '</span>';
      html += '<input class="iv-lower" type="number" step="any" inputmode="decimal" ' +
        'aria-label="Interval ' + (index + 1) + ' lower limit" value="' + fmt(row.lower) + '">';
      html += '<span class="iv-sep">&ndash;</span>';
      html += '<input class="iv-upper" type="number" step="any" inputmode="decimal" ' +
        'aria-label="Interval ' + (index + 1) + ' upper limit" value="' + fmt(row.upper) + '">';
      if (settings.allowAddRemove) {
        html += '<button type="button" class="iv-remove" data-action="remove" ' +
          'aria-label="Remove interval ' + (index + 1) + '" title="Remove">&times;</button>';
      }
      html += '</div>';
    });
    list.innerHTML = html;
    list.hidden = false;

    renderKHint();
    renderBuilderAvailability();
  }

  /* ------------------------ Mutations ------------------------- */

  function clearIntervals(statusText) {
    state.rows = [];
    state.built = false;
    save();
    renderRows();
    message($('iv-error'), '');
    message($('iv-status'), statusText || '', statusText ? 'info' : '');
    notify();
  }

  // After a change: keep the table live when the structure is still
  // valid; hide it when the student must fix something first.
  function refreshAfterChange() {
    if (state.built && structureErrors().length > 0) {
      state.built = false;
    }
    save();
    renderRows();
    message($('iv-error'), '');
    notify();
  }

  function addRow() {
    var lowerRaw = $('iv-new-lower').value.trim();
    var upperRaw = $('iv-new-upper').value.trim();
    var errorEl = $('iv-error');

    if (lowerRaw === '' || upperRaw === '') {
      message(errorEl, 'Enter both a lower and an upper class limit.', 'error');
      return;
    }

    var lower = Number(lowerRaw);
    var upper = Number(upperRaw);
    if (!isFinite(lower) || !isFinite(upper)) {
      message(errorEl, 'Class limits must be numbers.', 'error');
      return;
    }
    if (!(lower < upper)) {
      message(errorEl, 'The lower limit must be less than the upper limit.', 'error');
      return;
    }

    state.rows.push({ lower: lower, upper: upper });
    $('iv-new-lower').value = '';
    $('iv-new-upper').value = '';
    message($('iv-status'), '');
    refreshAfterChange();
    $('iv-new-lower').focus();
  }

  function removeRow(index) {
    if (!getSettings().allowAddRemove) {
      return;
    }
    state.rows.splice(index, 1);
    message($('iv-status'), '');
    refreshAfterChange();
  }

  function build() {
    var errorEl = $('iv-error');

    if (state.rows.length === 0) {
      message(errorEl, 'Add at least one class interval first.', 'error');
      return;
    }

    var errors = structureErrors();
    if (errors.length > 0) {
      message(errorEl, errors[0], 'error');
      return;
    }

    message(errorEl, '');
    message($('iv-status'), '');
    state.built = true;
    save();
    notify();

    if (window.BPS) {
      window.BPS.goToStep(5);
    }
  }

  /* ------------------------ Events ---------------------------- */

  function bindEvents() {
    // Method selection — switching clears intervals (their meaning changes)
    Array.prototype.forEach.call(
      document.querySelectorAll('input[name="interval-method"]'),
      function (radio) {
        radio.addEventListener('change', function () {
          if (state.method === radio.value) {
            return;
          }
          state.method = radio.value;
          if (state.rows.length > 0) {
            clearIntervals('Intervals cleared because the method changed.');
          } else {
            save();
            message($('iv-error'), '');
            message($('iv-status'), '');
            notify();
          }
        });
      }
    );

    $('btn-iv-add').addEventListener('click', addRow);
    $('btn-iv-build').addEventListener('click', build);

    // Enter key in the builder adds an interval
    ['iv-new-lower', 'iv-new-upper'].forEach(function (id) {
      $(id).addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
          event.preventDefault();
          addRow();
        }
      });
    });

    // Row editing and removal (delegated)
    var list = $('iv-list');
    list.addEventListener('input', function (event) {
      var rowEl = event.target.closest('.iv-row');
      if (!rowEl) {
        return;
      }
      var index = Number(rowEl.getAttribute('data-index'));
      var value = Number(event.target.value);
      if (!isFinite(value)) {
        return;
      }
      if (event.target.classList.contains('iv-lower')) {
        state.rows[index].lower = value;
      } else if (event.target.classList.contains('iv-upper')) {
        state.rows[index].upper = value;
      } else {
        return;
      }
      // Keep the table live while the structure stays valid; hide it
      // (without re-rendering the inputs, so focus is preserved) when
      // the edit creates an overlap or an invalid class.
      if (state.built && structureErrors().length > 0) {
        state.built = false;
      }
      save();
      message($('iv-error'), '');
      renderKHint();
      renderBuilderAvailability();
      notify();
    });

    list.addEventListener('click', function (event) {
      var button = event.target.closest('[data-action="remove"]');
      if (!button) {
        return;
      }
      var rowEl = button.closest('.iv-row');
      removeRow(Number(rowEl.getAttribute('data-index')));
    });

    // K entry in the calculations step drives the progress hint
    $('in-k').addEventListener('input', renderKHint);

    // Faculty settings changes
    document.addEventListener('bps:settings-changed', function () {
      renderMethodAvailability();
      renderRows();
    });

    // A new dataset invalidates existing intervals
    document.addEventListener('bps:dataset-published', function () {
      if (state.rows.length > 0 || state.built) {
        clearIntervals('New dataset — your intervals were cleared.');
      } else {
        renderBuilderAvailability();
      }
    });
  }

  /* ---------------------- Initialisation ---------------------- */

  function init() {
    var stored = readJSON(IV_KEY, null);
    if (stored && (stored.method === 'inclusive' || stored.method === 'exclusive')) {
      state.method = stored.method;
      state.built = stored.built === true;
      state.rows = Array.isArray(stored.rows)
        ? stored.rows.filter(function (row) {
            return row && isFinite(row.lower) && isFinite(row.upper);
          })
        : [];
    }

    document.querySelector('input[name="interval-method"][value="' + state.method + '"]').checked = true;

    renderMethodAvailability();
    renderRows();
    bindEvents();
  }

  init();
})();
