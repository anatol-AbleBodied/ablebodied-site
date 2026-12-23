/**
 * Saves what people send from https://ablebodied.org/update/ in the
 * "Form updates" tab of the spreadsheet this script belongs to. It only adds
 * rows there and never changes another tab. Photos go to a folder in your
 * Google Drive that only you can open, with links to them in the row.
 *
 * To set it up:
 * 1. In the spreadsheet, open Extensions > Apps Script, paste this whole file
 *    over what is there, and save.
 * 2. Choose "setUp" beside Run, press Run, and allow what it asks for. It makes
 *    the tab and the folder.
 * 3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 * 4. Copy the web app's address (it ends in /exec) into `updateForm` in
 *    src/lib/site.ts.
 * After changing this script: save, run setUp again, then Deploy > Manage
 * deployments > Edit > Version: New version > Deploy. The address stays the same.
 */
const TAB = 'Form updates';
const COLUMNS = [
  'Sent', 'Status', 'About', 'ID', 'Name', 'Changes', 'Handcycles added',
  'Handcycles removed', 'Handcycles there now', 'Note', 'Sent by', 'Their e-mail',
  'Wiki page', 'Data', 'Result', 'Photos', 'Photo credit', 'Photos of', 'Connection',
];
const LONGEST = 40000; // A cell holds 50,000 characters.
const A_DAY = 300; // More than this in a day is not people.
const FOLDER = 'Form updates: photos';
const PHOTOS = 8; // In one update.
const PHOTOS_A_DAY = 400;
const LONGEST_PHOTO = 4000000; // Letters of base64: 3 MB. The form sends about 0.5 MB.

function setUp() {
  tab();
  console.log(`The photos will be in ${folder().getUrl()}`);
}

function doPost(event) {
  try {
    const body = (event.postData && event.postData.contents) || '';
    if (!body || body.length > LONGEST + PHOTOS * LONGEST_PHOTO) return answer({ ok: false, error: 'Too long' });
    const { photos: sentPhotos, ...sent } = JSON.parse(body);
    const photos = list(sentPhotos).map((photo) => String((photo && photo.data) || ''));
    const data = JSON.stringify(sent);
    if (data.length > LONGEST) return answer({ ok: false, error: 'Too long' });
    // A field people cannot see: only a robot fills it in.
    if (sent.trap) return answer({ ok: true });
    if (!sent.name || !['Organization', 'Handcycle', 'Equipment'].includes(sent.about))
      return answer({ ok: false, error: 'Not from the form' });
    // The form asks for both: an e-mail to reach them, and how they are connected to it.
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(sent.email || '')) || !list(sent.affiliation).length)
      return answer({ ok: false, error: 'No e-mail or connection' });
    // "/9j/" is how a JPEG begins.
    if (photos.length > PHOTOS || photos.some((photo) => photo.length > LONGEST_PHOTO || !photo.startsWith('/9j/')))
      return answer({ ok: false, error: 'Not photos from the form' });
    if (photos.length && sent.mayUse !== true) return answer({ ok: false, error: 'No permission for the photos' });
    if (!counted('sent', 1, A_DAY) || (photos.length && !counted('photos', photos.length, PHOTOS_A_DAY)))
      return answer({ ok: false, error: 'Too many today' });
    add(sent, data, photos.length ? save(sent, photos) : []);
    return answer({ ok: true });
  } catch (error) {
    console.error(error);
    return answer({ ok: false, error: 'Not saved' });
  }
}

/** The tab, made if it is not there. */
function tab() {
  const file = SpreadsheetApp.getActiveSpreadsheet();
  const there = file.getSheetByName(TAB) || file.insertSheet(TAB, file.getNumSheets());
  if (there.getMaxColumns() < COLUMNS.length)
    there.insertColumnsAfter(there.getMaxColumns(), COLUMNS.length - there.getMaxColumns());
  const titles = there.getRange(1, 1, 1, COLUMNS.length);
  const now = titles.getValues()[0];
  // Only where there is none, as after an older copy of this script.
  if (now.some((title) => !title))
    titles.setValues([now.map((title, index) => title || COLUMNS[index])]).setFontWeight('bold');
  there.setFrozenRows(1);
  return there;
}

/** The folder for photos. It is found by its id: somebody could share another of the same name with you. */
function folder() {
  const store = PropertiesService.getScriptProperties();
  const id = store.getProperty('folder');
  if (id) {
    const there = DriveApp.getFolderById(id);
    if (!there.isTrashed()) return there;
  }
  const made = DriveApp.createFolder(FOLDER);
  store.setProperty('folder', made.getId());
  return made;
}

/** Puts the photos in the folder and gives their addresses. */
function save(sent, photos) {
  const into = folder();
  const name = `${sent.id || 'New'} ${sent.name}`.replace(/[^\p{L}\p{N} .-]/gu, '').slice(0, 80);
  return photos.map((photo, index) =>
    into
      .createFile(Utilities.newBlob(Utilities.base64Decode(photo), 'image/jpeg', `${name} ${index + 1}.jpg`))
      .getUrl(),
  );
}

function add(sent, data, photos) {
  const handcycles = sent.handcycles || {};
  const changes = list(sent.changes)
    .map((change) => `${change.field}: ${change.from ? `${change.from} → ` : ''}${change.to || '(remove)'}`)
    .join('\n');
  tab().appendRow([
    new Date(), 'New', cell(sent.about), cell(sent.id || 'New'), cell(sent.name), cell(changes),
    cell(list(handcycles.added).join('\n')), cell(list(handcycles.removed).join('\n')),
    cell(list(handcycles.now).join('\n')), cell(sent.note), cell(sent.by), cell(sent.email),
    cell(sent.wiki), cell(data), '', cell(photos.join('\n')), cell(sent.credit),
    cell(sent.photosOf), cell(list(sent.affiliation).join('\n')),
  ]);
}

const list = (value) => (Array.isArray(value) ? value : []);

/** Text only: what begins like a formula must not run as one. */
function cell(value) {
  const text = String(value || '').slice(0, LONGEST);
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

/** Counts these, unless today would then have too many. */
function counted(what, more, most) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const store = PropertiesService.getScriptProperties();
    const today = new Date().toISOString().slice(0, 10);
    const [day, count] = (store.getProperty(what) || '').split(' ');
    const after = (day === today ? Number(count) : 0) + more;
    if (after > most) return false;
    store.setProperty(what, `${today} ${after}`);
    return true;
  } finally {
    lock.releaseLock();
  }
}

function answer(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
