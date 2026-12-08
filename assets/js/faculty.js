/* =========================================================
   Biostatistics Practical Simulator — faculty module (Module 7)
   Faculty dashboard: password gate plus the dashboard actions
   that live outside the settings card (new practical exercise).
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
    'bps.graph.v1',
    'bps.analysis.v1'
  ];

  /* ---------------- Faculty password gate ----------------
     Only the SHA-256 hash of the password is stored here; the
     password itself never appears in code, docs or commits.
     Unlock state lives in localStorage, so a device that has
     typed the password stays unlocked; failed attempts are
     tracked in sessionStorage (cleared when the tab closes). */
  var PASSWORD_HASH = 'aa49c1d26d115df02f221a3493d47900113b2f93b4e3a1b44ed132ec672d9b21';
  var UNLOCK_KEY = 'bps.faculty.unlocked.v1';
  var LOCKOUT_KEY = 'bps.faculty.lockout.v1';
  var MAX_FAILURES = 5;
  var LOCKOUT_MS = 15000;

  var lockTimer = null;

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

  /* --------------------- SHA-256 ------------------------
     Native crypto.subtle is used when available (secure
     origins: https and file://). The pure-JS version below is
     a plain FIPS 180-4 implementation for any context that
     lacks it. Both paths are verified to produce the same
     digest in the browser tests. ASCII input only. */

  var SHA_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5,
    0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
    0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
    0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3,
    0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5,
    0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  function rotr(value, bits) {
    return ((value >>> bits) | (value << (32 - bits))) | 0;
  }

  function sha256Sync(text) {
    /* --- padding: ASCII bytes + 0x80 + zeros + 64-bit length --- */
    var bytes = [];
    for (var i = 0; i < text.length; i++) {
      var code = text.charCodeAt(i);
      if (code >> 8) {
        return null; /* non-ASCII — this fallback is ASCII-only */
      }
      bytes.push(code);
    }
    var bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) {
      bytes.push(0);
    }
    bytes.push(0, 0, 0, 0); /* high 32 bits (inputs < 512 MB) */
    bytes.push((bitLen >>> 24) & 255, (bitLen >>> 16) & 255,
               (bitLen >>> 8) & 255, bitLen & 255);

    /* --- hash state --- */
    var h = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
      0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
    ];

    for (var off = 0; off < bytes.length; off += 64) {
      var w = new Array(64);
      var t;
      for (t = 0; t < 16; t++) {
        w[t] = ((bytes[off + t * 4] << 24) | (bytes[off + t * 4 + 1] << 16) |
                (bytes[off + t * 4 + 2] << 8) | bytes[off + t * 4 + 3]) | 0;
      }
      for (t = 16; t < 64; t++) {
        var s0 = (rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3)) | 0;
        var s1 = (rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10)) | 0;
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
      }

      var a = h[0], b = h[1], c = h[2], d = h[3];
      var e = h[4], f = h[5], g = h[6], hh = h[7];

      for (t = 0; t < 64; t++) {
        var bigS1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) | 0;
        var ch = ((e & f) ^ (~e & g)) | 0;
        var t1 = (hh + bigS1 + ch + SHA_K[t] + w[t]) | 0;
        var bigS0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) | 0;
        var maj = ((a & b) ^ (a & c) ^ (b & c)) | 0;
        var t2 = (bigS0 + maj) | 0;
        hh = g; g = f; f = e;
        e = (d + t1) | 0;
        d = c; c = b; b = a;
        a = (t1 + t2) | 0;
      }

      h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0;
      h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
      h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0;
      h[6] = (h[6] + g) | 0; h[7] = (h[7] + hh) | 0;
    }

    var hex = '';
    for (var idx = 0; idx < 8; idx++) {
      for (var shift = 3; shift >= 0; shift--) {
        var byte = (h[idx] >>> (shift * 8)) & 255;
        hex += (byte < 16 ? '0' : '') + byte.toString(16);
      }
    }
    return hex;
  }

  function bytesToHex(buffer) {
    var bytes = new Uint8Array(buffer);
    var hex = '';
    for (var i = 0; i < bytes.length; i++) {
      hex += ('0' + bytes[i].toString(16)).slice(-2);
    }
    return hex;
  }

  function hashPassword(text) {
    if (window.crypto && window.crypto.subtle && window.crypto.subtle.digest) {
      return window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
        .then(bytesToHex)
        .catch(function () {
          return sha256Sync(text);
        });
    }
    return Promise.resolve(sha256Sync(text));
  }

  /* ------------------- Lock state ------------------------ */

  function isUnlocked() {
    try {
      return window.localStorage.getItem(UNLOCK_KEY) === '1';
    } catch (err) {
      return false;
    }
  }

  function setUnlocked(on) {
    try {
      if (on) {
        window.localStorage.setItem(UNLOCK_KEY, '1');
      } else {
        window.localStorage.removeItem(UNLOCK_KEY);
      }
    } catch (err) {
      /* storage unavailable — gate re-locks on every load */
    }
  }

  function readLockout() {
    try {
      var raw = window.sessionStorage.getItem(LOCKOUT_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      return null;
    }
  }

  function writeLockout(record) {
    try {
      if (record) {
        window.sessionStorage.setItem(LOCKOUT_KEY, JSON.stringify(record));
      } else {
        window.sessionStorage.removeItem(LOCKOUT_KEY);
      }
    } catch (err) {
      /* storage unavailable — lockout lasts this page view only */
    }
  }

  /* Milliseconds left in the current lockout (0 when free).
     Expired records are cleared as a side effect. */
  function lockRemaining() {
    var rec = readLockout();
    if (!rec || !rec.until) {
      return 0;
    }
    var left = rec.until - Date.now();
    if (left <= 0) {
      writeLockout(null);
      return 0;
    }
    return left;
  }

  function applyLockState() {
    var unlocked = isUnlocked();
    var lockCard = $('faculty-lock');
    var content = $('faculty-content');
    if (lockCard) {
      lockCard.hidden = unlocked;
    }
    if (content) {
      content.hidden = !unlocked;
    }
    if (unlocked) {
      setBanner($('faculty-lock-error'), '');
    }
  }

  function startLockout() {
    var btn = $('btn-faculty-unlock');
    var err = $('faculty-lock-error');

    function tick() {
      var left = lockRemaining();
      if (left <= 0) {
        if (lockTimer) {
          window.clearInterval(lockTimer);
          lockTimer = null;
        }
        if (btn) {
          btn.disabled = false;
          btn.textContent = 'Unlock';
        }
        setBanner(err, '');
        return;
      }
      var secs = Math.ceil(left / 1000);
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Try again in ' + secs + 's';
      }
      setBanner(err,
        'Too many failed attempts \u2014 locked for ' + secs +
        ' second' + (secs === 1 ? '' : 's') + '.', 'error');
    }

    tick();
    if (!lockTimer) {
      lockTimer = window.setInterval(tick, 250);
    }
  }

  function tryUnlock() {
    var input = $('faculty-password');
    var btn = $('btn-faculty-unlock');
    if (!input || !btn || lockRemaining() > 0) {
      return;
    }

    var typed = input.value;
    if (!typed) {
      setBanner($('faculty-lock-error'), 'Enter the password to continue.', 'error');
      input.focus();
      return;
    }

    btn.disabled = true;
    hashPassword(typed).then(function (hex) {
      if (hex && hex === PASSWORD_HASH) {
        writeLockout(null);
        setUnlocked(true);
        loadFacultyTests();
        input.value = '';
        applyLockState();
        var title = document.querySelector('#faculty-panel .section-title');
        if (title) {
          title.setAttribute('tabindex', '-1');
          title.focus();
        }
        return;
      }

      btn.disabled = false;
      var rec = readLockout() || { fails: 0, until: 0 };
      if (rec.until && rec.until > Date.now()) {
        return; /* another attempt landed during hashing */
      }
      rec.fails = (rec.fails || 0) + 1;

      if (rec.fails >= MAX_FAILURES) {
        writeLockout({ fails: 0, until: Date.now() + LOCKOUT_MS });
        input.value = '';
        startLockout();
        return;
      }

      writeLockout(rec);
      var left = MAX_FAILURES - rec.fails;
      setBanner($('faculty-lock-error'),
        'Incorrect password \u2014 ' + left + ' attempt' +
        (left === 1 ? '' : 's') + ' remaining before a 15-second lockout.', 'error');
      input.select();
      input.focus();
    }).catch(function () {
      btn.disabled = false;
      setBanner($('faculty-lock-error'),
        'Could not verify the password in this browser context.', 'error');
    });
  }

  function lockNow() {
    setUnlocked(false);
    writeLockout(null);
    if (lockTimer) {
      window.clearInterval(lockTimer);
      lockTimer = null;
    }
    applyLockState();
    var btn = $('btn-faculty-unlock');
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Unlock';
    }
    var input = $('faculty-password');
    if (input) {
      input.focus();
    }
  }

  /* ---------------- Saved test library ------------------- */

  function formatTestDate(value) {
    if (!value) {
      return '';
    }
    var d = new Date(value);
    return isNaN(d.getTime()) ? String(value) : d.toLocaleString();
  }

  function loadFacultyTests() {
    var list = $('faculty-test-list');
    var msg = $('faculty-tests-msg');
    if (!list) {
      return;
    }

    if (!window.BPS || !window.BPS.cloud || typeof window.BPS.cloud.list !== 'function') {
      var attempts = (loadFacultyTests._attempts || 0) + 1;
      loadFacultyTests._attempts = attempts;
      if (attempts <= 12) {
        window.setTimeout(loadFacultyTests, 200);
        return;
      }
      list.innerHTML = '';
      setBanner(msg, 'Class sync is not configured, so saved tests cannot be listed yet.', 'error');
      return;
    }
    loadFacultyTests._attempts = 0;
    if (window.BPS.cloud.isConfigured && !window.BPS.cloud.isConfigured()) {
      list.innerHTML = '';
      setBanner(msg, 'Add the class sheet Web App URL in Class sync to list saved tests.', 'error');
      return;
    }

    list.innerHTML = '<p class="hint">Loading saved tests\u2026</p>';
    setBanner(msg, '');

    window.BPS.cloud.list().then(function (tests) {
      list.innerHTML = '';
      if (!tests.length) {
        var empty = document.createElement('p');
        empty.className = 'faculty-test-empty';
        empty.textContent = 'No tests have been published yet.';
        list.appendChild(empty);
        return;
      }

      tests.forEach(function (test) {
        var item = document.createElement('div');
        item.className = 'faculty-test-item';

        var code = document.createElement('span');
        code.className = 'test-id';
        code.textContent = test.code || '';
        item.appendChild(code);

        var title = document.createElement('span');
        title.className = 'faculty-test-item-title';
        title.textContent = test.title || 'Practical Dataset';
        item.appendChild(title);

        var meta = document.createElement('span');
        meta.className = 'faculty-test-item-meta';
        meta.textContent = formatTestDate(test.savedAt);
        item.appendChild(meta);

        list.appendChild(item);
      });
    }).catch(function (error) {
      list.innerHTML = '';
      var detail = String((error && error.message) || error || '');
      if (detail === 'unknown_action') {
        setBanner(msg,
          'Your Apps Script needs the updated Code.gs to list saved tests. ' +
          'Replace it and deploy a new version, then press Refresh.', 'error');
      } else if (detail === 'not_configured') {
        setBanner(msg, 'Add the class sheet Web App URL in Class sync first.', 'error');
      } else {
        setBanner(msg,
          'Could not list saved tests (' + detail + '). Check the class sheet connection.', 'error');
      }
    });
  }

  /* ---------------- New test wizard ---------------------- */

  function selectedTopics() {
    var ids = ['freq', 'ct', 'disp', 'cv', 'sem'];
    return ids.filter(function (id) {
      var el = $('new-topic-' + id);
      return el && el.checked;
    });
  }

  function setupNewTestWizard() {
    var newBtn = $('btn-new-test');
    var continueBtn = $('btn-new-test-continue');
    var wizard = $('new-test-wizard');
    var builder = $('new-test-builder');
    var msg = $('new-test-msg');
    if (!newBtn || !wizard || !builder) {
      return;
    }

    newBtn.addEventListener('click', function () {
      wizard.hidden = false;
      builder.hidden = true;
      setBanner(msg, '');
      var preview = $('preview-card');
      if (preview) {
        preview.hidden = true;
      }
      var codeBox = $('class-code-box');
      if (codeBox) {
        codeBox.hidden = true;
      }
      var copyPanel = $('faculty-copy-panel');
      if (copyPanel) {
        copyPanel.hidden = true;
      }
      if (window.BPS && window.BPS.facultyReport &&
          typeof window.BPS.facultyReport.reset === 'function') {
        window.BPS.facultyReport.reset();
      }
      wizard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    if (continueBtn) {
      continueBtn.addEventListener('click', function () {
        if (!selectedTopics().length) {
          setBanner(msg, 'Choose at least one topic for this test.', 'error');
          return;
        }
        builder.hidden = false;
        setBanner(msg, '');
        builder.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }

  /* ---------------- New practical exercise --------------- */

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

  /* ---------------------- Init -------------------------- */

  function init() {
    var btn = $('btn-new-exercise');
    if (btn) {
      btn.addEventListener('click', newExercise);
    }

    var refresh = $('btn-refresh-tests');
    if (refresh) {
      refresh.addEventListener('click', loadFacultyTests);
    }
    setupNewTestWizard();
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', loadFacultyTests);
    } else {
      window.setTimeout(loadFacultyTests, 0);
    }
    document.addEventListener('bps:test-published', function () {
      window.setTimeout(loadFacultyTests, 500);
    });

    var unlock = $('btn-faculty-unlock');
    var lock = $('btn-faculty-lock');
    var password = $('faculty-password');

    if (unlock) {
      unlock.addEventListener('click', tryUnlock);
    }
    if (lock) {
      lock.addEventListener('click', lockNow);
    }
    if (password) {
      password.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
          event.preventDefault();
          tryUnlock();
        }
      });
    }

    applyLockState();
    if (lockRemaining() > 0) {
      startLockout();
    }

    // If a restored session opens straight onto the locked Faculty
    // tab, focus the password field (the observer below only fires
    // when the panel is toggled).
    if (!isUnlocked()) {
      var restoredPanel = $('faculty-panel');
      if (restoredPanel && !restoredPanel.hidden) {
        var restoredInput = $('faculty-password');
        if (restoredInput) {
          restoredInput.focus();
        }
      }
    }

    // Opening the Faculty tab while locked focuses the password field
    var panel = $('faculty-panel');
    if (panel && window.MutationObserver) {
      new MutationObserver(function () {
        if (!panel.hidden && !isUnlocked() && lockRemaining() <= 0) {
          var input = $('faculty-password');
          if (input) {
            input.focus();
          }
        }
      }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
    }
  }

  /* Exposed for browser tests (hash verification only —
     the password itself is never available to script). */
  window.BPS = window.BPS || {};
  window.BPS.faculty = {
    hashPassword: hashPassword,
    sha256Sync: sha256Sync
  };

  init();
})();
