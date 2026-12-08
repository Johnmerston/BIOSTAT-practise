/* =========================================================
   Biostatistics Practical Simulator — application core
   Home navigation, full-page Faculty/Student views, student
   module navigation, stepper and session persistence
   ========================================================= */

(function () {
  'use strict';

  var SESSION_KEY = 'bps.session.v1';
  var CALC_KEY = 'bps.calc.v1';
  var PREFS_KEY = 'bps.prefs.v1';
  var VIEW_KEY = 'bps.view.v1';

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
  var openModuleButtons =
    Array.prototype.slice.call(document.querySelectorAll('[data-open-module]'));
  var viewButtons =
    Array.prototype.slice.call(document.querySelectorAll('[data-view-mode]'));

  var panels = {
    home: document.getElementById('home-panel'),
    faculty: document.getElementById('faculty-panel'),
    student: document.getElementById('student-panel')
  };

  var studentMenu = document.getElementById('student-menu');
  var studentWorkspace = document.getElementById('student-workspace');
  var workspaceTitle = document.getElementById('workspace-title');
  var backModulesBtn = document.getElementById('btn-back-modules');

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

  var state = { mode: 'home', step: 1, studentView: 'menu' };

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
    writeJSON(SESSION_KEY, {
      mode: state.mode,
      step: state.step,
      studentView: state.studentView
    });
  }

  /* ---------------- Practical layout sizing ---------------- */
  // The student workspace behaves like its own window: the raw-data
  // strip takes the top ~20% and the active module the bottom ~80%.
  // Size it to the viewport so each module opens as its own screen.

  function fitPracticalLayout() {
    var layout = document.getElementById('practical-layout');
    if (!layout || !layout.offsetParent) {
      return;
    }
    var rect = layout.getBoundingClientRect();
    // Leave a small gap on phones so the workspace fills the visible
    // screen; desktop keeps the container's normal breathing room.
    var compact = window.matchMedia('(max-width: 640px)').matches;
    var bottomGap = compact ? 8 : 40;
    var viewportHeight = (window.visualViewport && window.visualViewport.height)
      ? window.visualViewport.height
      : window.innerHeight;
    var available = viewportHeight - rect.top - bottomGap;
    layout.style.height = Math.max(400, Math.round(available)) + 'px';
  }

  /* -------------------- Student views ---------------------- */

  function showStudentView(view) {
    state.studentView = view === 'menu' ? 'menu' : 'workspace';
    if (panels.student) {
      panels.student.classList.toggle('is-workspace', state.studentView === 'workspace');
    }
    if (studentMenu) {
      studentMenu.hidden = state.studentView !== 'menu';
    }
    if (studentWorkspace) {
      studentWorkspace.hidden = state.studentView !== 'workspace';
    }
    if (state.studentView === 'workspace') {
      window.requestAnimationFrame(fitPracticalLayout);
      // The compact mobile header (and its hidden page bar) can settle
      // one frame later; re-measure once the transition has finished.
      window.setTimeout(fitPracticalLayout, 300);
    }
  }

  function moduleTitle(id) {
    var btn = document.querySelector('[data-open-module="' + id + '"]');
    return btn ? (btn.getAttribute('data-module-title') || '') : '';
  }

  function openStudentMenu() {
    setMode('student', { view: 'menu' });
  }

  function openModule(id) {
    setMode('student', { view: 'workspace' });

    var activeId = id;
    if (window.BPS && window.BPS.analysis &&
        typeof window.BPS.analysis.setModule === 'function') {
      window.BPS.analysis.setModule(id);
      // A module disabled by faculty falls back to the frequency
      // distribution — reflect whichever module is actually active.
      if (typeof window.BPS.analysis.getState === 'function') {
        var analysisState = window.BPS.analysis.getState();
        if (analysisState && analysisState.active) {
          activeId = analysisState.active;
        }
      }
      if (typeof window.BPS.analysis.refreshModules === 'function') {
        window.BPS.analysis.refreshModules();
      }
    }

    if (workspaceTitle) {
      workspaceTitle.textContent = moduleTitle(activeId) || 'Student workspace';
    }
    if (window.BPS.dataset && typeof window.BPS.dataset.setStep === 'function') {
      window.BPS.dataset.setStep(state.step);
    }
    window.requestAnimationFrame(fitPracticalLayout);
  }

  /* ------------------- Mobile / desktop view ------------------ */

  function savedView() {
    try {
      return window.localStorage.getItem(VIEW_KEY) === 'desktop' ? 'desktop' : 'mobile';
    } catch (err) {
      return 'mobile';
    }
  }

  function markViewButtons() {
    var current = savedView();
    viewButtons.forEach(function (btn) {
      var active = btn.getAttribute('data-view-mode') === current;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function chooseView(view) {
    var target = view === 'desktop' ? 'desktop' : 'mobile';
    if (target === savedView()) {
      return;
    }
    try {
      window.localStorage.setItem(VIEW_KEY, target);
    } catch (err) {
      /* storage unavailable — the switch simply does nothing */
      return;
    }
    // The viewport is applied before layout, so reload the clean URL.
    // Saved work and the chosen module are kept.
    window.location.replace(window.location.pathname + window.location.hash);
  }

  /* ------------------------ Mode switch ----------------------- */

  function setMode(mode, opts) {
    if (!panels[mode]) {
      mode = 'home';
    }
    state.mode = mode;

    Object.keys(panels).forEach(function (key) {
      if (panels[key]) {
        panels[key].hidden = key !== mode;
      }
    });

    if (mode === 'student') {
      var view = opts && opts.view ? opts.view : state.studentView;
      showStudentView(view);
    }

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
      btnNext.textContent = target === 6 ? 'Next: Export' : 'Next';
    }

    if (!opts || !opts.silent) {
      window.scrollTo(0, 0);
    }
    if (window.BPS && window.BPS.dataset &&
        typeof window.BPS.dataset.setStep === 'function') {
      window.BPS.dataset.setStep(target);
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
      setMode(btn.getAttribute('data-mode'), {
        view: btn.getAttribute('data-mode-view') || undefined
      });
    });
  });

  modeTargets.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = btn.getAttribute('data-mode-target');
      var view = btn.getAttribute('data-mode-view');
      setMode(target, view ? { view: view } : undefined);
      var step = btn.getAttribute('data-export-step');
      if (step) {
        goToStep(Number(step));
      }
    });
  });

  openModuleButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      openModule(btn.getAttribute('data-open-module'));
    });
  });

  viewButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      chooseView(btn.getAttribute('data-view-mode'));
    });
  });

  if (backModulesBtn) {
    backModulesBtn.addEventListener('click', openStudentMenu);
  }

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

  // The site always opens on the Home page. Saved work (dataset,
  // answers and the current step) is kept, but the landing screen
  // is the two-option home.
  var savedSession = readJSON(SESSION_KEY);
  var startStep = savedSession && Number(savedSession.step);
  if (startStep >= 1 && startStep <= totalSteps) {
    state.step = startStep;
  }

  setMode('home', { silent: true });
  goToStep(state.step, { silent: true });
  markViewButtons();

  window.addEventListener('resize', fitPracticalLayout);
  window.addEventListener('orientationchange', fitPracticalLayout);
  if (window.visualViewport && window.visualViewport.addEventListener) {
    window.visualViewport.addEventListener('resize', fitPracticalLayout);
  }

  /* ------------------- Shared module API ---------------------- */

  window.BPS = {
    setMode: setMode,
    openStudentMenu: openStudentMenu,
    openModule: openModule,
    goToStep: goToStep,
    getState: function () {
      return { mode: state.mode, step: state.step, studentView: state.studentView };
    },
    readJSON: readJSON,
    writeJSON: writeJSON
  };
})();
