/* =========================================================
   BIOSTAT class sync — Google Apps Script client
   =========================================================
   Faculty publish a dataset to a Google Sheet; students load it
   on any device by typing the class code (the Test ID).

   Reads use JSONP so they work even when the Apps Script web app
   does not expose CORS headers. Writes use a hidden form POST
   and are confirmed with a read-back.
   ========================================================= */

(function () {
  'use strict';

  var ENDPOINT_KEY = 'bps.cloud.endpoint.v1';
  var WRITE_KEY = 'bps.cloud.key.v1';

  function config() {
    return window.BPS_CLOUD || {};
  }

  function readLocal(key) {
    try {
      return window.localStorage.getItem(key) || '';
    } catch (err) {
      return '';
    }
  }

  function writeLocal(key, value) {
    try {
      if (value) {
        window.localStorage.setItem(key, value);
      } else {
        window.localStorage.removeItem(key);
      }
    } catch (err) {
      /* storage unavailable — the setting lasts for this page only */
    }
  }

  function endpoint() {
    return String(readLocal(ENDPOINT_KEY) || config().endpoint || '').trim();
  }

  function writeKey() {
    return String(readLocal(WRITE_KEY) || config().writeKey || '');
  }

  function isConfigured() {
    return /^https?:\/\/.+/i.test(endpoint());
  }

  // Accept the short class codes (TEST001), bare digits (001), the
  // older TEST-ABC123 format, and lower-case / spaced variants.
  function normalizeCode(raw) {
    var code = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (/^TEST[0-9]{3,4}$/.test(code)) {
      return code;
    }
    if (/^[0-9]{3,4}$/.test(code)) {
      return 'TEST' + code;
    }
    if (/^[A-Z0-9]{4,12}$/.test(code)) {
      code = (code.indexOf('TEST') === 0 && code.length > 4)
        ? 'TEST-' + code.slice(4)
        : 'TEST-' + code;
    }
    return /^TEST-[A-Z0-9]{4,12}$/.test(code) ? code : '';
  }

  function friendlyEndpoint() {
    var url = endpoint();
    try {
      return new URL(url).host;
    } catch (err) {
      return url;
    }
  }

  function jsonp(params, timeoutMs) {
    return new Promise(function (resolve, reject) {
      if (!isConfigured()) {
        reject(new Error('not_configured'));
        return;
      }

      var base = endpoint();
      var callbackName = 'bpsCloudCb_' + Date.now() + '_' +
        Math.floor(Math.random() * 1000000);
      var script = document.createElement('script');
      var timer = null;
      var finished = false;

      function cleanup() {
        if (finished) {
          return;
        }
        finished = true;
        if (timer) {
          window.clearTimeout(timer);
        }
        try {
          delete window[callbackName];
        } catch (err) {
          window[callbackName] = undefined;
        }
        if (script.parentNode) {
          script.parentNode.removeChild(script);
        }
      }

      window[callbackName] = function (data) {
        cleanup();
        resolve(data);
      };

      script.onerror = function () {
        cleanup();
        reject(new Error('network'));
      };

      var query = Object.keys(params).map(function (key) {
        return encodeURIComponent(key) + '=' + encodeURIComponent(params[key]);
      }).join('&');

      script.src = base +
        (base.indexOf('?') === -1 ? '?' : '&') +
        query +
        '&callback=' + encodeURIComponent(callbackName) +
        '&_=' + Date.now();

      timer = window.setTimeout(function () {
        cleanup();
        reject(new Error('timeout'));
      }, timeoutMs || 15000);

      document.head.appendChild(script);
    });
  }

  function postPayload(payload) {
    // Fast path: Apps Script returns a small JSON result and modern
    // browsers can read it cross-origin. If that is blocked, fall back
    // to the hidden form + read-back below.
    return fetch(endpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ payload: payload }).toString(),
      redirect: 'follow',
      cache: 'no-store'
    }).then(function (response) {
      return response.text();
    }).then(function (text) {
      try {
        return JSON.parse(text);
      } catch (err) {
        return null;
      }
    }).catch(function () {
      return null;
    });
  }

  function fetchJson(params, timeoutMs) {
    return new Promise(function (resolve, reject) {
      if (!isConfigured()) {
        reject(new Error('not_configured'));
        return;
      }

      var base = endpoint();
      var query = Object.keys(params).map(function (key) {
        return encodeURIComponent(key) + '=' + encodeURIComponent(params[key]);
      }).join('&');
      var url = base +
        (base.indexOf('?') === -1 ? '?' : '&') +
        query + '&_=' + Date.now();

      var controller = null;
      var timer = null;
      var finished = false;

      function finish() {
        finished = true;
        if (timer) {
          window.clearTimeout(timer);
        }
      }

      if (window.AbortController) {
        controller = new AbortController();
      }

      timer = window.setTimeout(function () {
        if (controller) {
          controller.abort();
        }
        finish();
        reject(new Error('timeout'));
      }, timeoutMs || 15000);

      fetch(url, {
        cache: 'no-store',
        redirect: 'follow',
        signal: controller ? controller.signal : undefined
      }).then(function (response) {
        return response.text();
      }).then(function (text) {
        if (finished) {
          return;
        }
        finish();
        try {
          resolve(JSON.parse(text));
        } catch (err) {
          reject(new Error('bad_response'));
        }
      }).catch(function (error) {
        if (finished) {
          return;
        }
        finish();
        reject(error);
      });
    });
  }

  // Prefer fetch (which reports errors immediately); fall back to JSONP
  // when a browser or network intermediary blocks the cross-origin read.
  function request(params, timeoutMs) {
    return fetchJson(params, timeoutMs).catch(function () {
      return jsonp(params, timeoutMs);
    });
  }

  function submitPayload(payload) {
    return new Promise(function (resolve) {
      var frameName = 'bpsCloudPost_' + Date.now();
      var frame = document.createElement('iframe');
      frame.name = frameName;
      frame.title = 'Class sync upload';
      frame.style.display = 'none';
      frame.setAttribute('aria-hidden', 'true');

      var form = document.createElement('form');
      form.method = 'POST';
      form.action = endpoint();
      form.target = frameName;
      form.style.display = 'none';

      var field = document.createElement('input');
      field.type = 'hidden';
      field.name = 'payload';
      field.value = payload;
      form.appendChild(field);

      document.body.appendChild(frame);
      document.body.appendChild(form);
      form.submit();

      // The upload runs in the hidden frame; the read-back below is
      // what actually confirms it reached the sheet.
      window.setTimeout(function () {
        if (form.parentNode) {
          form.parentNode.removeChild(form);
        }
        if (frame.parentNode) {
          frame.parentNode.removeChild(frame);
        }
        resolve();
      }, 1500);
    });
  }

  function save(dataset) {
    if (!isConfigured()) {
      return Promise.reject(new Error('not_configured'));
    }
    var code = normalizeCode(dataset && dataset.testId);
    if (!code) {
      return Promise.reject(new Error('invalid_code'));
    }

    var payload = JSON.stringify({
      action: 'save',
      code: code,
      key: writeKey(),
      dataset: dataset
    });

    if (payload.length > 240000) {
      return Promise.reject(new Error('too_large'));
    }

    return postPayload(payload).then(function (result) {
      if (result && result.ok) {
        return { code: code };
      }
      if (result && result.ok === false) {
        throw new Error(result.error || 'save_failed');
      }
      // Cross-origin response unavailable: use the form fallback and
      // confirm by reading the dataset back.
      return submitPayload(payload).then(function () {
        return confirmSaved(code, dataset);
      });
    });
  }

  function confirmSaved(code, dataset) {
    return new Promise(function (resolve) {
      var attempts = 0;

      function retry() {
        attempts += 1;
        if (attempts >= 10) {
          // The write may still be queued on a slow connection.
          resolve({ code: code, unconfirmed: true });
          return;
        }
        window.setTimeout(attempt, 700 + attempts * 250);
      }

      function attempt() {
        load(code).then(function (remote) {
          var sameLength = remote && Array.isArray(remote.x) &&
            remote.x.length === dataset.x.length;
          var sameFirst = remote && Array.isArray(remote.x) &&
            String(remote.x[0]) === String(dataset.x[0]);
          if (sameLength && sameFirst) {
            resolve({ code: code });
          } else {
            retry();
          }
        }).catch(retry);
      }

      window.setTimeout(attempt, 1000);
    });
  }

  function list() {
    if (!isConfigured()) {
      return Promise.reject(new Error('not_configured'));
    }
    return request({ action: 'list' }, 15000).then(function (response) {
      if (!response || !response.ok) {
        throw new Error((response && response.error) || 'list_failed');
      }
      return Array.isArray(response.tests) ? response.tests : [];
    });
  }

  function load(rawCode) {
    if (!isConfigured()) {
      return Promise.reject(new Error('not_configured'));
    }    var code = normalizeCode(rawCode);
    if (!code) {
      return Promise.reject(new Error('invalid_code'));
    }

    return request({ action: 'get', code: code }, 15000).then(function (response) {
      if (!response || !response.ok) {
        var error = new Error((response && response.error) || 'load_failed');
        error.code = code;
        throw error;
      }
      var dataset = response.dataset;
      if (!dataset || typeof dataset !== 'object' ||
          !Array.isArray(dataset.x) || !dataset.x.length) {
        throw new Error('invalid_dataset');
      }
      dataset.testId = code;
      return dataset;
    });
  }

  function ping() {
    return request({ action: 'ping' }, 12000).then(function (response) {
      if (!response || !response.ok) {
        throw new Error((response && response.error) || 'ping_failed');
      }
      return response;
    });
  }

  /* ======================== UI binding ======================== */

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

  var loadMessages = {
    not_configured: 'Class sync is not set up on this app yet. Ask your faculty for a shareable link instead.',
    invalid_code: 'The class sheet did not recognize that code. Check it with your faculty — for example TEST001.',
    not_found: 'No dataset was found for that code. Check the code with your faculty and try again.',
    empty: 'That class code has no dataset yet. Ask your faculty to publish again.',
    invalid_dataset: 'The class sheet sent back an unreadable dataset. Ask your faculty to publish again.',
    network: 'Could not reach the class sheet. Check your internet connection and try again.',
    timeout: 'The class sheet took too long to answer. Check your connection and try again.',
    load_failed: 'The class sheet could not load that dataset. Try again in a moment.'
  };

  function loadErrorMessage(error) {
    var key = String((error && error.message) || error || 'load_failed');
    return loadMessages[key] || loadMessages.load_failed;
  }

  function initStudentLoad() {
    var form = document.getElementById('cloud-load');
    var input = document.getElementById('cloud-code');
    var button = document.getElementById('btn-cloud-load');
    var msg = document.getElementById('cloud-load-msg');
    if (!form || !input || !button) {
      return;
    }

    var defaultLabel = button.textContent;

    function submit() {
      if (button.disabled) {
        return;
      }
      message(msg, '');
      var code = normalizeCode(input.value);
      if (!code) {
        message(msg, loadMessages.invalid_code, 'error');
        input.focus();
        return;
      }

      button.disabled = true;
      button.textContent = 'Loading\u2026';

      load(code).then(function (dataset) {
        button.disabled = false;
        button.textContent = defaultLabel;

        if (!window.BPS || !window.BPS.dataset ||
            typeof window.BPS.dataset.applyRemote !== 'function') {
          message(msg, 'This page is out of date. Reload it and try again.', 'error');
          return;
        }

        var outcome = window.BPS.dataset.applyRemote(
          dataset,
          'Class dataset ' + code + ' loaded from Google Sheets.'
        );

        if (outcome !== 'ok') {
          message(msg, loadMessages.invalid_dataset, 'error');
        }
      }).catch(function (error) {
        button.disabled = false;
        button.textContent = defaultLabel;
        message(msg, loadErrorMessage(error), 'error');
      });
    }

    button.addEventListener('click', submit);
    input.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') {
        event.preventDefault();
        submit();
      }
    });
  }

  function initFacultySettings() {
    var status = document.getElementById('cloud-status');
    var endpointInput = document.getElementById('cloud-endpoint');
    var keyInput = document.getElementById('cloud-key');
    var saveBtn = document.getElementById('btn-cloud-save');
    var testBtn = document.getElementById('btn-cloud-test');
    var msg = document.getElementById('cloud-settings-msg');
    if (!status || !endpointInput || !saveBtn || !testBtn) {
      return;
    }

    endpointInput.value = endpoint();
    if (keyInput) {
      keyInput.value = readLocal(WRITE_KEY);
      if (!keyInput.value && config().writeKey) {
        keyInput.placeholder = 'Using the key in cloud-config.js';
      }
    }

    function refreshStatus() {
      if (isConfigured()) {
        status.textContent = 'Class sync is on \u00b7 ' + friendlyEndpoint() +
          '. Publish a dataset to create a sheet tab named after its class code.';
        status.setAttribute('data-kind', 'ok');
      } else {
        status.textContent = 'Class sync is not configured yet. Add your Apps Script ' +
          'Web App URL in assets/js/cloud-config.js, or enter it under Server settings.';
        status.removeAttribute('data-kind');
      }
    }

    saveBtn.addEventListener('click', function () {
      var value = endpointInput.value.trim();
      if (value && !/^https?:\/\//i.test(value)) {
        message(msg, 'The Web App URL must start with https:// (or http:// for local testing).', 'error');
        return;
      }
      if (value && value === String(config().endpoint || '').trim()) {
        writeLocal(ENDPOINT_KEY, '');
      } else {
        writeLocal(ENDPOINT_KEY, value);
      }
      writeLocal(WRITE_KEY, keyInput ? keyInput.value.trim() : '');
      endpointInput.value = endpoint();
      refreshStatus();
      message(msg, isConfigured()
        ? 'Server settings saved on this device.'
        : 'Server settings cleared. The app will use assets/js/cloud-config.js.', 'ok');
    });

    testBtn.addEventListener('click', function () {
      message(msg, 'Testing the connection\u2026', 'ok');
      testBtn.disabled = true;
      ping().then(function () {
        testBtn.disabled = false;
        message(msg, 'Connected. The Google Sheet is reachable.', 'ok');
      }).catch(function (error) {
        testBtn.disabled = false;
        var key = String((error && error.message) || error);
        if (key === 'not_configured') {
          message(msg, 'Add the Web App URL first.', 'error');
        } else {
          message(msg, 'Could not reach the class sheet (' + key +
            '). Check the URL, access setting and internet connection.', 'error');
        }
      });
    });

    refreshStatus();
  }

  function init() {
    initStudentLoad();
    initFacultySettings();

    if (window.BPS) {
      window.BPS.cloud = {
        save: save,
        load: load,
        list: list,
        ping: ping,
        isConfigured: isConfigured,
        endpoint: endpoint,
        normalizeCode: normalizeCode
      };
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
