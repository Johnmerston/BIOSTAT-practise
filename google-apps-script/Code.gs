/**
 * BIOSTAT class dataset sync — Google Apps Script backend
 * =======================================================
 *
 * Stores each published dataset in its own tab named after the class
 * code (the Test ID, e.g. TEST-7K3Q9M). Students only read; faculty
 * publish from the dashboard.
 *
 * SETUP (one time)
 * 1. Create a new Google Sheet and open Extensions > Apps Script.
 * 2. Replace the contents of Code.gs with this file.
 * 3. Recommended: Project Settings > Script properties > Add property
 *      WRITE_KEY = <a long random phrase>
 *    Then enter the same key once in Faculty > Class sync > Server settings.
 * 4. Deploy > New deployment > Web app:
 *      Description: BIOSTAT class sync
 *      Execute as: Me
 *      Who has access: Anyone
 * 5. Authorise, then copy the Web app URL (it ends in /exec).
 * 6. Put that URL in assets/js/cloud-config.js (endpoint) so every
 *    student device can reach the sheet, and redeploy the site.
 *
 * NOTES
 * - One tab is created per published code. Google Sheets allows up to
 *   200 tabs; create a fresh spreadsheet each term.
 * - Datasets are stored as JSON chunks so large practicals fit.
 * - The spreadsheet itself stays private to the faculty Google account.
 */

var DATA_VERSION = 'bps-dataset-v2';
var MAX_PAYLOAD = 250000; // characters of dataset JSON
var MAX_CHUNK = 45000;    // safely below the 50,000 character cell limit

function doGet(e) {
  var params = (e && e.parameter) || {};
  var result;
  try {
    var action = String(params.action || 'ping');
    if (action === 'ping') {
      result = {
        ok: true,
        app: 'bps-cloud',
        version: DATA_VERSION,
        time: new Date().toISOString()
      };
    } else if (action === 'get') {
      result = readDataset(params.code);
    } else if (action === 'list') {
      result = listDatasets();
    } else {
      result = { ok: false, error: 'unknown_action' };
    }
  } catch (err) {
    result = { ok: false, error: messageOf(err) };
  }
  return respond(result, params.callback);
}

function doPost(e) {
  var result;
  try {
    var body = {};
    if (e && e.parameter && e.parameter.payload) {
      body = JSON.parse(e.parameter.payload);
    } else if (e && e.postData && e.postData.contents) {
      body = JSON.parse(e.postData.contents);
    }
    result = saveDataset(body);
  } catch (err) {
    result = { ok: false, error: messageOf(err) };
  }
  return respond(result, null);
}

function respond(data, callback) {
  var json = JSON.stringify(data);
  if (callback) {
    var safe = String(callback).replace(/[^\w.$]/g, '');
    return ContentService
      .createTextOutput(safe + '(' + json + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService
    .createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}

function messageOf(err) {
  return String((err && err.message) || err || 'error');
}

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
  if (!/^TEST-[A-Z0-9]{4,12}$/.test(code)) {
    throw new Error('invalid_code');
  }
  return code;
}

function readSheetJson(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return '';
  }
  return sheet
    .getRange(2, 1, lastRow - 1, 1)
    .getValues()
    .map(function (row) { return String(row[0] || ''); })
    .filter(function (part) { return part.length > 0; })
    .join('');
}

function readDataset(rawCode) {
  var code = normalizeCode(rawCode);
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName(code);

  // Short codes published before the short-code update were stored in
  // tabs double-prefixed by the old script (TEST-TEST002). Keep them
  // readable after the update.
  if (!sheet && /^TEST[0-9]{3,4}$/.test(code)) {
    sheet = book.getSheetByName('TEST-' + code);
  }

  if (!sheet) {
    return { ok: false, error: 'not_found', code: code };
  }

  var json = readSheetJson(sheet);
  if (!json) {
    return { ok: false, error: 'empty', code: code };
  }

  var dataset = JSON.parse(json);
  if (!dataset || !Array.isArray(dataset.x) || !dataset.x.length) {
    return { ok: false, error: 'invalid_dataset', code: code };
  }

  dataset.testId = code;
  return {
    ok: true,
    code: code,
    savedAt: String(sheet.getRange(1, 3).getValue() || ''),
    dataset: dataset
  };
}

function listDatasets() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheets = book.getSheets();
  var tests = [];

  sheets.forEach(function (sheet) {
    var name = sheet.getName();
    if (!/^TEST-?[A-Z0-9]{3,12}$/.test(name)) {
      return;
    }
    var lastRow = sheet.getLastRow();
    var title = lastRow >= 1 ? String(sheet.getRange(1, 2).getValue() || '') : '';
    var saved = lastRow >= 1 ? sheet.getRange(1, 3).getValue() : '';
    tests.push({
      code: name,
      title: title,
      savedAt: saved instanceof Date ? saved.toISOString() : String(saved || '')
    });
  });

  tests.sort(function (a, b) {
    return String(b.savedAt).localeCompare(String(a.savedAt));
  });

  return { ok: true, tests: tests };
}

function saveDataset(body) {
  if (!body || body.action !== 'save') {
    return { ok: false, error: 'invalid_request' };
  }

  var expectedKey = PropertiesService.getScriptProperties().getProperty('WRITE_KEY');
  if (expectedKey && String(body.key || '') !== expectedKey) {
    return { ok: false, error: 'unauthorized' };
  }

  var dataset = body.dataset;
  if (!dataset || typeof dataset !== 'object' ||
      !Array.isArray(dataset.x) || !dataset.x.length) {
    return { ok: false, error: 'invalid_dataset' };
  }

  var code = normalizeCode(body.code || dataset.testId);
  dataset.testId = code;

  var json = JSON.stringify(dataset);
  if (json.length > MAX_PAYLOAD) {
    return { ok: false, error: 'too_large' };
  }

  var chunks = [];
  for (var i = 0; i < json.length; i += MAX_CHUNK) {
    chunks.push([json.slice(i, i + MAX_CHUNK)]);
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var book = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = book.getSheetByName(code);
    if (sheet) {
      var existingJson = readSheetJson(sheet);
      if (existingJson) {
        var existing = null;
        try {
          existing = JSON.parse(existingJson);
        } catch (ignore) {
          existing = null;
        }
        if (existing) {
          var sameX = JSON.stringify(existing.x) === JSON.stringify(dataset.x);
          var sameY = JSON.stringify(existing.y || null) ===
            JSON.stringify(dataset.y || null);
          if (!sameX || !sameY) {
            return { ok: false, error: 'code_exists', code: code };
          }
        }
      }
    } else {
      sheet = book.insertSheet(code);
    }

    sheet.clear();
    sheet.getRange(1, 1, 1, 4).setValues([[
      code,
      String(dataset.title || ''),
      new Date(),
      DATA_VERSION
    ]]);
    if (chunks.length) {
      sheet.getRange(2, 1, chunks.length, 1).setValues(chunks);
    }
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  return { ok: true, code: code, savedAt: new Date().toISOString() };
}
