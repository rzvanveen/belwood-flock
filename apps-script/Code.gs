/**
 * Belwood Hills Flock — Google Sheet backend for the phone app.
 *
 * Paste this whole file into Extensions → Apps Script of the
 * "Belwood Hills Flock Data" sheet, change FARM_PIN below, then
 * Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone).
 * Copy the Web app URL into the phone app's Data tab together with the PIN.
 */
const FARM_PIN = '1234';   // ← change this to your own PIN (anyone with the PIN can read and change the flock)

const SHEEP_COLS = ['Tag','Mother','DOB','Sex','BornAs','Castrated','Health','HealthDate','Deworms','Vaccinations','HoofTrims','ShipFlag','Shipped','Died','Cause','Notes','Added','Updated'];
const SCAN_COLS = ['Year','Tag','Lambs','ScanDate'];
const LOG_COLS = ['Date','Tag','Entry','Logged'];
const TEXT_COLS = new Set(['Tag','Mother','DOB','Sex','HealthDate','Shipped','Died','Cause','Notes','Added','Updated','ScanDate','Date','Entry','Logged']);
// app field  <->  sheet column
const FIELD = {tag:'Tag',dam:'Mother',dob:'DOB',sex:'Sex',birth:'BornAs',castrated:'Castrated',health:'Health',healthDate:'HealthDate',
  deworms:'Deworms',vacc:'Vaccinations',hoof:'HoofTrims',shipFlag:'ShipFlag',shipped:'Shipped',died:'Died',cause:'Cause',notes:'Notes',added:'Added',updated:'Updated'};
const NUM_FIELDS = new Set(['birth','health','deworms','vacc','hoof']);
const BOOL_FIELDS = new Set(['castrated','shipFlag']);

function doGet(e) { return respond_((e && e.parameter) || {}); }
function doPost(e) {
  let body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return json_({ok:false, error:'bad_json'}); }
  return respond_(body);
}

function respond_(p) {
  try {
    if (String(p.pin || '') !== String(FARM_PIN)) return json_({ok:false, error:'pin'});
    const action = p.action || 'all';
    if (action === 'ping') return json_({ok:true, name: ss_().getName(), url: ss_().getUrl()});
    if (action === 'all') return json_(Object.assign({ok:true}, readAll_()));
    if (action === 'ops') {
      const lock = LockService.getScriptLock();
      lock.waitLock(30000);
      let applied = [];
      try { applied = applyOps_(p.ops || []); SpreadsheetApp.flush(); }
      finally { lock.releaseLock(); }
      return json_(Object.assign({ok:true, applied: applied}, readAll_()));
    }
    return json_({ok:false, error:'unknown_action'});
  } catch (err) {
    return json_({ok:false, error: String(err && err.message || err)});
  }
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }

/** Returns the sheet with the expected headers, creating the sheet or missing columns as needed. */
function sheet_(name, cols) {
  const book = ss_();
  let sh = book.getSheetByName(name);
  if (!sh) { sh = book.insertSheet(name); sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold'); sh.setFrozenRows(1); }
  const lastCol = Math.max(sh.getLastColumn(), 1);
  const head = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  cols.forEach(c => { if (head.indexOf(c) < 0) { head.push(c); sh.getRange(1, head.length).setValue(c).setFontWeight('bold'); } });
  const idx = {}; head.forEach((h, i) => { if (h) idx[h] = i; });
  return {sh: sh, head: head, idx: idx};
}

function cellOut_(v, tz) {
  if (v instanceof Date) return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  return v;
}
function asBool_(v) { return v === true || String(v).toUpperCase() === 'TRUE' || v === 1 || v === '1'; }

function readAll_() {
  const tz = ss_().getSpreadsheetTimeZone();
  const S = sheet_('Sheep', SHEEP_COLS);
  const sheep = [];
  const last = S.sh.getLastRow();
  if (last > 1) {
    const vals = S.sh.getRange(2, 1, last - 1, S.head.length).getValues();
    vals.forEach(row => {
      const tag = String(row[S.idx.Tag] || '').trim();
      if (!tag) return;
      const o = {};
      Object.keys(FIELD).forEach(f => {
        let v = cellOut_(row[S.idx[FIELD[f]]], tz);
        if (NUM_FIELDS.has(f)) v = Number(v) || 0;
        else if (BOOL_FIELDS.has(f)) v = asBool_(v);
        else v = v == null ? '' : String(v).trim();
        if (v) o[f] = v;
      });
      o.tag = tag;
      sheep.push(o);
    });
  }
  const C = sheet_('Scans', SCAN_COLS);
  const scans = [];
  if (C.sh.getLastRow() > 1) {
    C.sh.getRange(2, 1, C.sh.getLastRow() - 1, C.head.length).getValues().forEach(r => {
      const tag = String(r[C.idx.Tag] || '').trim(); if (!tag) return;
      const n = r[C.idx.Lambs];
      scans.push([Number(r[C.idx.Year]) || 0, tag, n === '' || n == null ? null : Number(n), String(cellOut_(r[C.idx.ScanDate], tz) || '')]);
    });
  }
  const L = sheet_('Log', LOG_COLS);
  const log = [];
  if (L.sh.getLastRow() > 1) {
    L.sh.getRange(2, 1, L.sh.getLastRow() - 1, L.head.length).getValues().forEach(r => {
      const tag = String(r[L.idx.Tag] || '').trim(); if (!tag) return;
      log.push([String(cellOut_(r[L.idx.Date], tz) || ''), tag, String(r[L.idx.Entry] || '')]);
    });
  }
  return {sheep: sheep, scans: scans, log: log, sheetUrl: ss_().getUrl(), serverTime: new Date().toISOString()};
}

/** Applies queued changes from the phone. Each op carries an id so a retried upload is never applied twice. */
function applyOps_(ops) {
  const cache = CacheService.getScriptCache();
  const S = sheet_('Sheep', SHEEP_COLS);
  const lastRow = S.sh.getLastRow();
  const tags = lastRow > 1 ? S.sh.getRange(2, S.idx.Tag + 1, lastRow - 1, 1).getValues().map(r => String(r[0]).trim()) : [];
  const rowOf = {}; tags.forEach((t, i) => { if (t && !(t in rowOf)) rowOf[t] = i + 2; });
  const width = S.head.length;
  const formats = [S.head.map(h => TEXT_COLS.has(h) ? '@' : 'General')];
  const applied = [];

  const writeSheep = (rec, oldTag) => {
    const key = oldTag && rowOf[oldTag] ? oldTag : rec.tag;
    let row = rowOf[key];
    let current;
    if (row) current = S.sh.getRange(row, 1, 1, width).getValues()[0];
    else { row = S.sh.getLastRow() + 1; current = new Array(width).fill(''); }
    Object.keys(FIELD).forEach(f => {
      if (!(f in rec)) return;
      let v = rec[f];
      if (BOOL_FIELDS.has(f)) v = !!v;
      else if (NUM_FIELDS.has(f)) v = Number(v) ? Number(v) : '';
      else v = v == null ? '' : String(v);
      current[S.idx[FIELD[f]]] = v;
    });
    const rng = S.sh.getRange(row, 1, 1, width);
    rng.setNumberFormats(formats);
    rng.setValues([current]);
    if (oldTag && oldTag !== rec.tag) {
      delete rowOf[oldTag];
      // point lambs at the renamed mother
      const n = S.sh.getLastRow() - 1;
      if (n > 0) {
        const mcol = S.sh.getRange(2, S.idx.Mother + 1, n, 1);
        const mv = mcol.getValues();
        let changed = false;
        mv.forEach(r => { if (String(r[0]).trim() === oldTag) { r[0] = rec.tag; changed = true; } });
        if (changed) mcol.setValues(mv);
      }
      // keep the sheep's history under its new tag
      const L = sheet_('Log', LOG_COLS);
      const ln = L.sh.getLastRow() - 1;
      if (ln > 0) {
        const tcol = L.sh.getRange(2, L.idx.Tag + 1, ln, 1);
        const tv = tcol.getValues();
        let changed = false;
        tv.forEach(r => { if (String(r[0]).trim() === oldTag) { r[0] = rec.tag; changed = true; } });
        if (changed) tcol.setValues(tv);
      }
    }
    rowOf[rec.tag] = row;
  };

  ops.forEach(op => {
    if (!op || !op.id) return;
    if (cache.get('op_' + op.id)) { applied.push(op.id); return; }
    if (op.type === 'upsert' && op.rec && op.rec.tag) writeSheep(op.rec, op.oldTag);
    else if (op.type === 'delete' && op.tag && rowOf[op.tag]) {
      const r = rowOf[op.tag];
      S.sh.deleteRow(r);
      delete rowOf[op.tag];
      Object.keys(rowOf).forEach(t => { if (rowOf[t] > r) rowOf[t]--; });
    }
    else if (op.type === 'log' && op.tag) {
      const L = sheet_('Log', LOG_COLS);
      const row = new Array(L.head.length).fill('');
      row[L.idx.Date] = String(op.d || ''); row[L.idx.Tag] = String(op.tag); row[L.idx.Entry] = String(op.t || ''); row[L.idx.Logged] = new Date().toISOString();
      const r = L.sh.getLastRow() + 1;
      L.sh.getRange(r, 1, 1, row.length).setNumberFormats([L.head.map(h => TEXT_COLS.has(h) ? '@' : 'General')]).setValues([row]);
    }
    else if (op.type === 'scan' && op.tag) {
      const C = sheet_('Scans', SCAN_COLS);
      const n = C.sh.getLastRow() - 1;
      let target = 0;
      if (n > 0) {
        const vals = C.sh.getRange(2, 1, n, C.head.length).getValues();
        for (let i = 0; i < vals.length; i++) {
          if (Number(vals[i][C.idx.Year]) === Number(op.year) && String(vals[i][C.idx.Tag]).trim() === op.tag) { target = i + 2; break; }
        }
      }
      const row = new Array(C.head.length).fill('');
      row[C.idx.Year] = Number(op.year); row[C.idx.Tag] = op.tag; row[C.idx.Lambs] = op.n == null ? '' : Number(op.n); row[C.idx.ScanDate] = String(op.date || '');
      const r = target || C.sh.getLastRow() + 1;
      C.sh.getRange(r, 1, 1, row.length).setNumberFormats([C.head.map(h => TEXT_COLS.has(h) ? '@' : 'General')]).setValues([row]);
    }
    cache.put('op_' + op.id, '1', 21600);
    applied.push(op.id);
  });
  return applied;
}
