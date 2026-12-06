/* =========================================================
   Biostatistics Practical Simulator — calculations module
   Student manual calculation entry (Xmin, Xmax, R, K, h),
   faculty-controlled validation, attempts and answer reveal.
   ========================================================= */

(function () {
  'use strict';

  var SETTINGS_KEY = 'bps.settings.v1';
  var STATE_KEY = 'bps.calcstate.v1';
  var DATASET_KEY = 'bps.dataset.v1';

  var FIELDS = [
    { key: 'xmin', input: 'in-xmin', status: 'st-xmin', label: 'X\u2098\u1d62\u2099' },
    { key: 'xmax', input: 'in-xmax', status: 'st-xmax', label: 'X\u2098\u2090\u2093' },
    { key: 'R', input: 'in-range', status: 'st-range', label: 'R' },
    { key: 'k', input: 'in-k', status: 'st-k', label: 'K' },
    { key: 'h', input: 'in-h', status: 'st-h', label: 'h' }
  ];

  var DEFAULT_SETTINGS = {
    validation: true,   // compare entries against expected values
    attempts: 0,        // 0 = unlimited
    reveal: false,      // show expected values after submission
    expectedK: null,    // faculty override (default: square-root method, round(√n))
    expectedH: null,    // faculty override (default: R/K rounded up)
    allowedMethods: 'both',   // inclusive / exclusive availability
    allowAddRemove: true,     // students may add or remove intervals
    allowedTypes: ['histogram', 'bar', 'polygon'],  // graph types students may use
    allowCustomize: true,     // students may customise graph appearance
    // Unit I analysis modules students may use (frequency
    // distribution is always available)
    analyses: { ct: true, disp: true, cv: true, sem: true }
  };

  var settings;
  var state;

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

  /* ------------------- Settings and state -------------------- */

  function loadSettings() {
    var stored = readJSON(SETTINGS_KEY, null) || {};
    var allowedTypes = Array.isArray(stored.allowedTypes)
      ? stored.allowedTypes.filter(function (t) {
          return t === 'histogram' || t === 'bar' || t === 'polygon';
        })
      : [];
    if (allowedTypes.length === 0) {
      allowedTypes = ['histogram', 'bar', 'polygon'];
    }
    var storedAnalyses = stored.analyses || {};
    var analyses = {};
    ['ct', 'disp', 'cv', 'sem'].forEach(function (key) {
      analyses[key] = storedAnalyses[key] !== false;
    });
    return {
      validation: stored.validation !== false,
      attempts: Number.isInteger(stored.attempts) && stored.attempts > 0 ? stored.attempts : 0,
      reveal: stored.reveal === true,
      expectedK: Number.isFinite(stored.expectedK) && stored.expectedK >= 1
        ? Math.round(stored.expectedK)
        : null,
      expectedH: Number.isFinite(stored.expectedH) && stored.expectedH > 0
        ? stored.expectedH
        : null,
      allowedMethods: stored.allowedMethods === 'inclusive' || stored.allowedMethods === 'exclusive'
        ? stored.allowedMethods
        : 'both',
      allowAddRemove: stored.allowAddRemove !== false,
      allowedTypes: allowedTypes,
      allowCustomize: stored.allowCustomize !== false,
      analyses: analyses
    };
  }

  function freshState() {
    return { fp: null, attemptsUsed: 0, results: null, submitted: false };
  }

  function saveState() {
    writeJSON(STATE_KEY, state);
  }

  /* ------------------------ Dataset -------------------------- */

  function validValues(ds) {
    return ds.x.filter(function (value) {
      return value !== null && isFinite(value);
    });
  }

  function getDataset() {
    var ds = readJSON(DATASET_KEY, null);
    if (!ds || !Array.isArray(ds.x) || ds.x.length === 0) {
      return null;
    }
    if (validValues(ds).length === 0) {
      return null;
    }
    return ds;
  }

  function fingerprint(ds) {
    var valid = validValues(ds);
    return ds.title + '|' + ds.x.length + '|' + valid[0] + '|' + valid[valid.length - 1];
  }

  /* ------------------ Expected values ------------------------
     Conventions (faculty may override K and h):
       Xmin / Xmax / R  — straight from the dataset
       K                — square-root method: round(√n), minimum 1
       h                — R / K rounded up (1 when R = 0)
     Nothing is shown to the student unless the faculty
     enables "reveal answers after submission".
  ------------------------------------------------------------- */

  function expectedValues(ds) {
    var valid = validValues(ds);
    if (valid.length === 0) {
      return null;
    }

    var xmin = valid[0];
    var xmax = valid[0];
    for (var i = 1; i < valid.length; i++) {
      if (valid[i] < xmin) {
        xmin = valid[i];
      }
      if (valid[i] > xmax) {
        xmax = valid[i];
      }
    }

    var range = xmax - xmin;
    var n = valid.length;

    var k = settings.expectedK !== null
      ? settings.expectedK
      : Math.max(1, Math.round(Math.sqrt(n)));

    var h = settings.expectedH !== null
      ? settings.expectedH
      : (range > 0 ? Math.ceil(range / k) : 1);

    return { xmin: xmin, xmax: xmax, R: range, k: k, h: h };
  }

  function closeEnough(entered, expected) {
    return Math.abs(entered - expected) <= Math.max(0.001, Math.abs(expected) * 1e-6);
  }

  function readEntered() {
    var entered = {};
    FIELDS.forEach(function (field) {
      var el = $(field.input);
      var raw = el.value.trim();
      var number = raw === '' ? NaN : Number(raw);
      entered[field.key] = isFinite(number) ? number : null;
    });
    return entered;
  }

  /* ------------------------ Rendering ------------------------- */

  function render() {
    var ds = getDataset();

    // A different dataset invalidates any previous checking
    if (ds) {
      var fp = fingerprint(ds);
      if (state.fp && state.fp !== fp) {
        state = freshState();
      }
      state.fp = fp;
    } else {
      state = freshState();
    }

    var hasDataset = !!ds;
    var exhausted = settings.validation &&
      settings.attempts > 0 &&
      state.attemptsUsed >= settings.attempts;
    var inputsDisabled = !hasDataset || exhausted;

    // Status strip
    $('calc-mode').textContent = settings.validation ? 'Validation on' : 'Validation off';
    $('calc-attempts').textContent = settings.attempts > 0
      ? state.attemptsUsed + ' of ' + settings.attempts + ' attempts used'
      : 'Unlimited attempts';

    // No-dataset hint
    $('calc-nods').hidden = hasDataset;

    // Enable / disable
    FIELDS.forEach(function (field) {
      $(field.input).disabled = inputsDisabled;
    });
    $('btn-submit-calc').disabled = inputsDisabled;

    // Per-field feedback (never reveals the expected value)
    FIELDS.forEach(function (field) {
      var status = $(field.status);
      if (state.results) {
        var correct = state.results[field.key];
        status.textContent = correct ? 'Correct' : 'Incorrect';
        status.className = 'field-status ' + (correct ? 'ok' : 'bad');
      } else {
        status.textContent = '';
        status.className = 'field-status';
      }
    });

    // Overall feedback banner
    var banner = $('calc-feedback');
    if (state.results) {
      var allCorrect = FIELDS.every(function (field) {
        return state.results[field.key];
      });
      if (allCorrect) {
        setBanner(banner, 'Correct. All values verified.', 'ok');
      } else {
        var text = 'Recheck your calculation.';
        if (settings.attempts > 0) {
          var left = settings.attempts - state.attemptsUsed;
          text += left > 0
            ? ' Attempts remaining: ' + left + '.'
            : ' No attempts remaining.';
        }
        setBanner(banner, text, 'error');
      }
    } else if (state.submitted && !settings.validation) {
      setBanner(banner, 'Calculations submitted.', 'info');
    } else {
      setBanner(banner, '');
    }

    // Expected-values reveal (faculty controlled)
    var revealBox = $('calc-reveal');
    if (settings.reveal && state.submitted && hasDataset) {
      var expected = expectedValues(ds);
      if (expected) {
        var list = '';
        FIELDS.forEach(function (field) {
          var value = expected[field.key];
          var shown = field.key === 'k'
            ? String(value)
            : (Number.isInteger(value) ? String(value) : String(Number(value.toFixed(6))));
          list += '<li>' + field.label + ' = ' + shown + '</li>';
        });
        $('calc-reveal-list').innerHTML = list;
        revealBox.hidden = false;
      } else {
        revealBox.hidden = true;
      }
    } else {
      revealBox.hidden = true;
    }
  }

  /* ------------------------ Submitting ------------------------ */

  function clearEntries() {
    FIELDS.forEach(function (field) {
      var el = $(field.input);
      if (el.value !== '') {
        el.value = '';
        // Fires the shared persistence listener so saved entries are wiped too
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
  }

  function submit() {
    var ds = getDataset();
    if (!ds) {
      return;
    }
    var expected = expectedValues(ds);
    if (!expected) {
      return;
    }

    // Validation disabled: record the submission without judging it
    if (!settings.validation) {
      state.submitted = true;
      state.results = null;
      saveState();
      render();
      return;
    }

    if (settings.attempts > 0 && state.attemptsUsed >= settings.attempts) {
      return;
    }

    var entered = readEntered();
    var results = {};
    FIELDS.forEach(function (field) {
      results[field.key] =
        entered[field.key] !== null &&
        closeEnough(entered[field.key], expected[field.key]);
    });

    state.attemptsUsed += 1;
    state.results = results;
    state.submitted = true;
    state.fp = fingerprint(ds);
    saveState();
    render();
  }

  /* ------------------- Faculty settings ---------------------- */

  function persistSettings(resetCalc) {
    writeJSON(SETTINGS_KEY, settings);

    // Calculation-related changes invalidate previous feedback
    if (resetCalc !== false) {
      state = freshState();
      saveState();
      render();
    }

    document.dispatchEvent(new CustomEvent('bps:settings-changed'));

    var status = $('settings-status');
    setBanner(status, 'Settings saved.', 'ok');
    window.clearTimeout(persistSettings._timer);
    persistSettings._timer = window.setTimeout(function () {
      setBanner(status, '');
    }, 2500);
  }

  function bindSettings() {
    $('set-validation').addEventListener('change', function () {
      settings.validation = this.checked;
      persistSettings();
    });

    $('set-reveal').addEventListener('change', function () {
      settings.reveal = this.checked;
      persistSettings();
    });

    $('set-attempts').addEventListener('change', function () {
      var value = Number(this.value);
      settings.attempts = Number.isInteger(value) && value > 0 ? value : 0;
      this.value = String(settings.attempts);
      persistSettings();
    });

    $('set-expected-k').addEventListener('change', function () {
      var raw = this.value.trim();
      var value = Number(raw);
      settings.expectedK = raw !== '' && Number.isFinite(value) && value >= 1
        ? Math.round(value)
        : null;
      this.value = settings.expectedK !== null ? String(settings.expectedK) : '';
      persistSettings();
    });

    $('set-expected-h').addEventListener('change', function () {
      var raw = this.value.trim();
      var value = Number(raw);
      settings.expectedH = raw !== '' && Number.isFinite(value) && value > 0 ? value : null;
      this.value = settings.expectedH !== null ? String(settings.expectedH) : '';
      persistSettings();
    });

    // Interval-related settings do not disturb calculation feedback
    $('set-methods').addEventListener('change', function () {
      settings.allowedMethods = this.value === 'inclusive' || this.value === 'exclusive'
        ? this.value
        : 'both';
      persistSettings(false);
    });

    $('set-addremove').addEventListener('change', function () {
      settings.allowAddRemove = this.checked;
      persistSettings(false);
    });

    // Graph permissions (Module 7)
    ['set-type-histogram', 'set-type-bar', 'set-type-polygon'].forEach(function (id) {
      $(id).addEventListener('change', function () {
        onTypeSettingChange(this);
      });
    });

    $('set-customize').addEventListener('change', function () {
      settings.allowCustomize = this.checked;
      persistSettings(false);
    });

    // Unit I analysis module visibility (frequency distribution stays on)
    ['set-an-ct', 'set-an-disp', 'set-an-cv', 'set-an-sem'].forEach(function (id) {
      $(id).addEventListener('change', function () {
        var key = id.replace('set-an-', '');
        settings.analyses[key] = this.checked;
        persistSettings(false);
      });
    });
  }

  function onTypeSettingChange(changed) {
    var types = [];
    if ($('set-type-histogram').checked) { types.push('histogram'); }
    if ($('set-type-bar').checked) { types.push('bar'); }
    if ($('set-type-polygon').checked) { types.push('polygon'); }

    if (types.length === 0) {
      // At least one graph type must stay enabled
      changed.checked = true;
      setBanner($('settings-status'),
        'At least one graph type must stay enabled.', 'warning');
      window.clearTimeout(onTypeSettingChange._timer);
      onTypeSettingChange._timer = window.setTimeout(function () {
        setBanner($('settings-status'), '');
      }, 3000);
      return;
    }

    settings.allowedTypes = types;
    persistSettings(false);
  }

  /* ---------------------- Initialisation ---------------------- */

  function init() {
    settings = loadSettings();
    state = readJSON(STATE_KEY, null) || freshState();

    // Reflect saved settings in the faculty controls
    $('set-validation').checked = settings.validation;
    $('set-reveal').checked = settings.reveal;
    $('set-attempts').value = String(settings.attempts);
    $('set-expected-k').value = settings.expectedK !== null ? String(settings.expectedK) : '';
    $('set-expected-h').value = settings.expectedH !== null ? String(settings.expectedH) : '';
    $('set-methods').value = settings.allowedMethods;
    $('set-addremove').checked = settings.allowAddRemove;
    $('set-type-histogram').checked = settings.allowedTypes.indexOf('histogram') !== -1;
    $('set-type-bar').checked = settings.allowedTypes.indexOf('bar') !== -1;
    $('set-type-polygon').checked = settings.allowedTypes.indexOf('polygon') !== -1;
    $('set-customize').checked = settings.allowCustomize;
    $('set-an-ct').checked = settings.analyses.ct;
    $('set-an-disp').checked = settings.analyses.disp;
    $('set-an-cv').checked = settings.analyses.cv;
    $('set-an-sem').checked = settings.analyses.sem;

    $('btn-submit-calc').addEventListener('click', submit);

    // Editing an entry clears stale feedback (the attempt count is kept)
    $('student-panel').querySelector('[data-step-panel="3"]').addEventListener('input', function () {
      if (state.results || state.submitted) {
        state.results = null;
        state.submitted = false;
        saveState();
        render();
      }
    });

    bindSettings();

    // A newly published dataset starts validation fresh
    document.addEventListener('bps:dataset-published', function () {
      state = freshState();
      clearEntries();
      saveState();
      render();
    });

    // Shared API for later modules (faculty configuration panel)
    window.BPS = window.BPS || {};
    window.BPS.settings = {
      get: function () {
        var copy = {};
        Object.keys(settings).forEach(function (key) {
          copy[key] = settings[key];
        });
        return copy;
      },
      reload: function () {
        settings = loadSettings();
        render();
      }
    };

    render();
  }

  init();
})();
