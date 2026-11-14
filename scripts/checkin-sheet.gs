// Google Apps Script web app: appends each check-in as a row in the bound sheet.
var HEADERS = ["timestamp", "name", "email", "linkedin", "role", "reason", "source", "country", "referrer", "userAgent"];

// Prefix an apostrophe so Sheets stores leading = + - @ values as text, not formulas.
function safe(v) {
  var s = v == null ? "" : String(v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    if (sheet.getLastRow() === 0) sheet.appendRow(HEADERS);
    sheet.appendRow(HEADERS.map(function (k) { return safe(data[k]); }));
    return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) })).setMimeType(ContentService.MimeType.JSON);
  }
}
