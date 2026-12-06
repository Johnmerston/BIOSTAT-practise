/* =========================================================
   Biostatistics Practical Simulator — application core
   Section switching, student stepper, session persistence
   ========================================================= */

(function () {
  'use strict';

  var SESSION_KEY = 'bps.session.v1';
  var CALC_KEY = 'bps.calc.v1';
  var PREFS_KEY = 'bps.prefs.v1';

  var STEP_NAMES = [
    'Home',
    'Dataset',
    'Calculations',
    'Class Intervals',
    'Frequency Table',
    'Graph Generator',
    'Export'
  ];

  /* ------------------------- Elements ------------------------- */

  var modeButtons = Array.prototype.slice.call(document.querySelectorAll('[data-mode]'));
  var modeTargets = Array.prototype.slice.call(document.querySelectorAll('[data-mode-target]'));

  var panels = {
    faculty: document.getElementById('faculty-panel'),
    student: document.getElementById('student-panel'),
    graph: document.getElementById('graph-panel')
  };

  var stepButtons = Array.prototype.slice.call(document.querySelectorAll('[data-step]'));
  var stepPanels = Array.prototype.slice.call(document.querySelectorAll('[data-step-panel]'));
  var gotoButtons = Array.prototype.slice.call(document.querySelectorAll('[data-goto-step]'));

  var btnPrev = document.getElementById('btn-prev');
  var btnNext = document.getElementById('btn-next');
  var progressFill = document.getElementById('progress-fill');
  var progressText = document.getElementById('progress-text');
  var progressPercent = document.getElementById('progress-percent');
  var progressTrack = document.querySelector('.progress-track');

  var totalSteps = stepPanels.length;

  var state = { mode: 'student', step: 1 };

  /* ---------------------- Session storage --------------------- */

  function readJSON(key) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      return null;
    }
  }

  function writeJSON(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      /* storage unavailable (private mode / quota) — ignore */
    }
  }

  function saveSession() {
    writeJSON(SESSION_KEY, { mode: state.mode, step: state.step });
  }

  /* ---------------- Practical layout sizing ---------------- */
  // The student workspace behaves like its own window: the raw-data
  // strip takes the top ~20% and the active module the bottom ~80%.
  // Size it to the viewport so each module opens as its own screen.

  function fitPracticalLayout() {
    var layout = document.getElementById('practical-layout');
    if (!layout) {
      return;
    }
    var docTop = layout.getBoundingClientRect().top + window.pageYOffset;
    var available = window.innerHeight - docTop - 14;
    layout.style.height = Math.max(400, Math.round(available)) + 'px';
  }

  /* ------------------------ Mode switch ----------------------- */

  function setMode(mode, opts) {
    if (!panels[mode]) {
      mode = 'student';
    }
    state.mode = mode;

    Object.keys(panels).forEach(function (key) {
      if (panels[key]) {
        panels[key].hidden = key !== mode;
      }
    });

    if (mode === 'student') {
      fitPracticalLayout();
    }

    modeButtons.forEach(function (btn) {
      var active = btn.getAttribute('data-mode') === mode;
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      btn.tabIndex = active ? 0 : -1;
    });

    if (!opts || !opts.silent) {
      window.scrollTo(0, 0);
    }
    saveSession();
  }

  /* ------------------------- Stepper -------------------------- */

  function goToStep(step, opts) {
    var target = Math.min(Math.max(1, step), totalSteps);
    state.step = target;

    stepPanels.forEach(function (panel) {
      panel.hidden = Number(panel.getAttribute('data-step-panel')) !== target;
    });

    stepButtons.forEach(function (btn) {
      var index = Number(btn.getAttribute('data-step'));
      var isActive = index === target;
      btn.classList.toggle('is-active', isActive);
      btn.classList.toggle('is-done', index < target);
      if (isActive) {
        btn.setAttribute('aria-current', 'step');
      } else {
        btn.removeAttribute('aria-current');
      }
    });

    var percent = Math.round((target / totalSteps) * 100);
    progressFill.style.width = percent + '%';
    progressText.textContent =
      'Step ' + target + ' of ' + totalSteps + ' \u00b7 ' + (STEP_NAMES[target - 1] || '');
    progressPercent.textContent = percent + '%';

    if (progressTrack) {
      progressTrack.setAttribute('aria-valuenow', String(target));
      progressTrack.setAttribute('aria-valuetext', 'Step ' + target + ' of ' + totalSteps);
    }

    if (btnPrev) {
      btnPrev.disabled = target === 1;
    }
    if (btnNext) {
      btnNext.disabled = target === totalSteps;
    }

    if (!opts || !opts.silent) {
      window.scrollTo(0, 0);
    }
    saveSession();
  }

  /* -------------------- Form persistence ---------------------- */

  function bindFieldGroup(panelSelector, storageKey, restore) {
    var panel = document.querySelector(panelSelector);
    if (!panel) {
      return;
    }

    var fields = Array.prototype.slice.call(panel.querySelectorAll('input'));

    var saved = readJSON(storageKey) || {};
    fields.forEach(function (field) {
      if (restore) {
        restore(field, saved);
      }
    });

    panel.addEventListener('input', function () {
      var data = {};
      fields.forEach(function (field) {
        if (field.type === 'radio') {
          if (field.checked) {
            data[field.name] = field.value;
          }
        } else {
          data[field.id] = field.value;
        }
      });
      writeJSON(storageKey, data);
    });
  }

  /* ------------------------- Events --------------------------- */

  modeButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      setMode(btn.getAttribute('data-mode'));
    });

    btn.addEventListener('keydown', function (event) {
      var index = modeButtons.indexOf(btn);
      var next = null;
      if (event.key === 'ArrowRight') {
        next = modeButtons[(index + 1) % modeButtons.length];
      } else if (event.key === 'ArrowLeft') {
        next = modeButtons[(index - 1 + modeButtons.length) % modeButtons.length];
      }
      if (next) {
        event.preventDefault();
        next.focus();
        setMode(next.getAttribute('data-mode'));
      }
    });
  });

  modeTargets.forEach(function (btn) {
    btn.addEventListener('click', function () {
      setMode(btn.getAttribute('data-mode-target'));
    });
  });

  stepButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      goToStep(Number(btn.getAttribute('data-step')));
    });
  });

  gotoButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      goToStep(Number(btn.getAttribute('data-goto-step')));
    });
  });

  if (btnPrev) {
    btnPrev.addEventListener('click', function () {
      goToStep(state.step - 1);
    });
  }

  if (btnNext) {
    btnNext.addEventListener('click', function () {
      goToStep(state.step + 1);
    });
  }

  /* ---------------------- Initialisation ---------------------- */

  bindFieldGroup('[data-step-panel="3"]', CALC_KEY, function (field, saved) {
    if (saved[field.id] !== undefined) {
      field.value = saved[field.id];
    }
  });

  bindFieldGroup('[data-step-panel="4"]', PREFS_KEY, function (field, saved) {
    if (field.type === 'radio' && saved[field.name] !== undefined) {
      field.checked = saved[field.name] === field.value;
    }
  });

  var savedSession = readJSON(SESSION_KEY);
  if (savedSession && panels[savedSession.mode]) {
    state.mode = savedSession.mode;
  }
  setMode(state.mode, { silent: true });

  window.addEventListener('resize', fitPracticalLayout);

  var startStep = savedSession && Number(savedSession.step);
  goToStep(startStep >= 1 && startStep <= totalSteps ? startStep : 1, { silent: true });

  /* ------------------- Shared module API ---------------------- */

  window.BPS = {
    setMode: setMode,
    goToStep: goToStep,
    getState: function () {
      return { mode: state.mode, step: state.step };
    },
    readJSON: readJSON,
    writeJSON: writeJSON
  };
})();
