/* =========================================================
   Biostatistics Practical Simulator — faculty module (Module 7)
   Faculty dashboard actions that live outside the settings
   card: creating a new practical exercise.
   ========================================================= */

(function () {
  'use strict';

  /* Student-work storage keys. bps.settings.v1 (the faculty
     configuration above) is deliberately kept. */
  var STUDENT_KEYS = [
    'bps.dataset.v1',
    'bps.intervals.v1',
    'bps.calcstate.v1',
    'bps.calc.v1',
    'bps.prefs.v1',
    'bps.graph.v1'
  ];

  function $(id) {
    return document.getElementById(id);
  }

  function removeKey(key) {
    try {
      window.localStorage.removeItem(key);
    } catch (err) {
      /* storage unavailable — modules still reset in memory */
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

  function newExercise() {
    STUDENT_KEYS.forEach(removeKey);

    // Students restart at Step 1 (the faculty stays on this dashboard)
    if (window.BPS && window.BPS.goToStep) {
      window.BPS.goToStep(1);
    }

    // Modules clear their in-memory state and re-render:
    // dataset.js wipes the published dataset and preview, then
    // dispatches bps:dataset-published so intervals, calculations,
    // frequency, graphs and export all refresh from the empty store.
    // graphs.js additionally restores default appearance.
    document.dispatchEvent(new CustomEvent('bps:new-exercise'));

    setBanner($('new-exercise-status'),
      'New practical exercise created \u2014 dataset, intervals, calculations ' +
      'and graph cleared. Exercise settings above were kept.',
      'ok');
  }

  function init() {
    var btn = $('btn-new-exercise');
    if (btn) {
      btn.addEventListener('click', newExercise);
    }
  }

  init();
})();
