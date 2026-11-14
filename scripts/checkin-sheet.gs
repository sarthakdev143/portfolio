// Google Apps Script web app: appends each check-in as a row in the bound sheet.
var HEADERS = ["timestamp", "name", "email", "linkedin", "role", "reason", "source", "country", "referrer", "userAgent"];

function doPost(e) {
  var data = JSON.parse(e.postData.contents);
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  if (sheet.getLastRow() === 0) sheet.appendRow(HEADERS);
  sheet.appendRow(HEADERS.map(function (k) { return data[k] || ""; }));
  return ContentService.createTextOutput("ok");
}
