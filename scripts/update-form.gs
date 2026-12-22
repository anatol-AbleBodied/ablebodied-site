/**
 * Saves what people send from https://ablebodied.org/update/ in the
 * "Form updates" tab of the spreadsheet this script belongs to. It only adds
 * rows there and never changes another tab.
 *
 * To set it up:
 * 1. In the spreadsheet, open Extensions > Apps Script, paste this whole file
 *    over what is there, and save.
 * 2. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 * 3. Copy the web app's address (it ends in /exec) into `updateForm` in
 *    src/lib/site.ts.
 * After changing this script: Deploy > Manage deployments > Edit > New version.
 */
const TAB = 'Form updates';
const COLUMNS = [
  'Sent', 'Status', 'About', 'ID', 'Name', 'Changes', 'Handcycles added',
  'Handcycles removed', 'Handcycles there now', 'Note', 'Sent by', 'Their e-mail',
  'Wiki page', 'Data',
];
const LONGEST = 40000; // A cell holds 50,000 characters.
const A_DAY = 300; // More than this in a day is not people.

function doPost(event) {
  try {
    const body = (event.postData && event.postData.contents) || '';
    if (!body || body.length > LONGEST) return answer({ ok: false, error: 'Too long' });
    const sent = JSON.parse(body);
    // A field people cannot see: only a robot fills it in.
    if (sent.trap) return answer({ ok: true });
    if (!sent.name || (sent.about !== 'Organization' && sent.about !== 'Handcycle'))
      return answer({ ok: false, error: 'Not from the form' });
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      if (!counted()) return answer({ ok: false, error: 'Too many today' });
      add(sent, body);
    } finally {
      lock.releaseLock();
    }
    return answer({ ok: true });
  } catch (error) {
    console.error(error);
    return answer({ ok: false, error: 'Not saved' });
  }
}

function add(sent, body) {
  const file = SpreadsheetApp.getActiveSpreadsheet();
  let tab = file.getSheetByName(TAB);
  if (!tab) {
    tab = file.insertSheet(TAB, file.getNumSheets());
    tab.appendRow(COLUMNS);
    tab.setFrozenRows(1);
    tab.getRange(1, 1, 1, COLUMNS.length).setFontWeight('bold');
  }
  const handcycles = sent.handcycles || {};
  const changes = list(sent.changes)
    .map((change) => `${change.field}: ${change.from ? `${change.from} → ` : ''}${change.to || '(remove)'}`)
    .join('\n');
  tab.appendRow([
    new Date(), 'New', cell(sent.about), cell(sent.id || 'New'), cell(sent.name), cell(changes),
    cell(list(handcycles.added).join('\n')), cell(list(handcycles.removed).join('\n')),
    cell(list(handcycles.now).join('\n')), cell(sent.note), cell(sent.by), cell(sent.email),
    cell(sent.wiki), cell(body),
  ]);
}

const list = (value) => (Array.isArray(value) ? value : []);

/** Text only: what begins like a formula must not run as one. */
function cell(value) {
  const text = String(value || '').slice(0, LONGEST);
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

/** Counts this one, unless today already had too many. */
function counted() {
  const store = PropertiesService.getScriptProperties();
  const today = new Date().toISOString().slice(0, 10);
  const [day, count] = (store.getProperty('sent') || '').split(' ');
  const before = day === today ? Number(count) : 0;
  if (before >= A_DAY) return false;
  store.setProperty('sent', `${today} ${before + 1}`);
  return true;
}

function answer(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
