/* Motore di verifica dei pacchetti Geo-IT3D.
   Riproduce le verifiche di check-GeoIT3D-model (https://github.com/BaterHub/check-GeoIT3D-model)
   e aggiunge controlli extra segnalati come tali. Funziona nel browser e in Node. */
(function (root) {
  'use strict';

  const REQUIRED = ['dem.ts', 'faults.ts', 'horizons.ts', 'units.ts', 'descriptor.json',
    'main_fault_attributes.csv', 'main_fault_derived_attributes.csv', 'main_fault_kinematics_attributes.csv',
    'main_horizon_attributes.csv', 'main_horizon_derived_attributes.csv', 'main_unit_attributes.csv'];

  const CSV = {
    'main_fault_attributes.csv': { cols: ['id', 'code_model', 'name_fault', 'name_model', 'name_system', 'type_fault', 'color_fault', 'color_tone', 'evaluation_method', 'observation_method', 'active_fault', 'seismogenic_fault', 'capable_fault'], len: { code_model: 4, name_fault: 15, name_model: 15, name_system: 15 } },
    'main_fault_derived_attributes.csv': { cols: ['id', 'code_model', 'mean_dip_azimuth', 'mean_dip_azimuth_uom', 'mean_dip', 'mean_dip_uom', 'mean_strike', 'mean_strike_uom'], len: { code_model: 4 } },
    'main_fault_kinematics_attributes.csv': { cols: ['id', 'code_model', 'net_slip', 'net_slip_uom', 'hor_throw', 'hor_throw_uom', 'ver_throw', 'ver_throw_uom', 'str_slip', 'str_slip_uom', 'heave', 'heave_uom', 'dip_slip', 'dip_slip_uom', 'rake', 'rake_uom', 'pitch', 'pitch_uom'], len: { code_model: 4 } },
    'main_horizon_attributes.csv': { cols: ['id', 'code_model', 'name_surface', 'name_model', 'type_contact', 'color_surface', 'color_tone', 'age_min_surface', 'age_max_surface', 'evaluation_method', 'observation_method', 'id_ref_unit_up', 'id_ref_unit_down'], len: { code_model: 4, name_surface: 15, name_model: 15 } },
    'main_horizon_derived_attributes.csv': { cols: ['id', 'code_model', 'mean_dip_azimuth', 'mean_dip_azimuth_uom', 'mean_dip', 'mean_dip_uom', 'mean_strike', 'mean_strike_uom'], len: { code_model: 4 } },
    'main_unit_attributes.csv': { cols: ['id', 'code_model', 'name_unit', 'name_model', 'type_unit', 'type_lithology_main', 'type_lithology_sec', 'color_unit', 'color_tone', 'id_surface_top', 'id_surface_bottom', 'age_up', 'age_low', 'type_event_process', 'type_event_environment'], len: { code_model: 4, name_unit: 15, name_model: 15 } }
  };
  const IDS = {
    'main_fault_attributes.csv': { id: 'FLT' }, 'main_fault_derived_attributes.csv': { id: 'FLT' }, 'main_fault_kinematics_attributes.csv': { id: 'FLT' },
    'main_horizon_attributes.csv': { id: 'SRF', id_ref_unit_up: 'UNT', id_ref_unit_down: 'UNT' }, 'main_horizon_derived_attributes.csv': { id: 'SRF' },
    'main_unit_attributes.csv': { id: 'UNT', id_surface_top: 'SRF', id_surface_bottom: 'SRF' }
  };
  const GROUPS = { faglie: ['main_fault_attributes.csv', 'main_fault_derived_attributes.csv', 'main_fault_kinematics_attributes.csv'], superfici: ['main_horizon_attributes.csv', 'main_horizon_derived_attributes.csv'], unita: ['main_unit_attributes.csv'] };
  const CODES = {
    'main_fault_attributes.csv': ['type_fault', 'color_fault', 'evaluation_method', 'observation_method'],
    'main_horizon_attributes.csv': ['type_contact', 'color_surface', 'evaluation_method', 'observation_method', 'age_min_surface', 'age_max_surface'],
    'main_unit_attributes.csv': ['type_unit', 'color_unit', 'type_event_process', 'type_event_environment', 'age_up', 'age_low', 'type_lithology_main', 'type_lithology_sec']
  };
  const BOOL = { 'main_fault_attributes.csv': ['active_fault', 'seismogenic_fault', 'capable_fault'] };
  const GOCAD = { 'faults.ts': { pfx: 'FLT', csv: 'main_fault_attributes.csv' }, 'horizons.ts': { pfx: 'SRF', csv: 'main_horizon_attributes.csv' }, 'units.ts': { pfx: 'UNT', csv: 'main_unit_attributes.csv' } };
  const KW = {
    header: ['GOCAD', 'TSurf', 'HEADER', 'name:', 'NAME', 'AXIS_NAME', 'AXIS_UNIT', 'ZPOSITIVE', 'GOCAD_ORIGINAL_COORDINATE_SYSTEM', 'END_ORIGINAL_COORDINATE_SYSTEM', 'PROPERTIES', 'PROP_LEGAL_RANGES', 'NO_DATA_VALUES', 'PROPERTY_CLASSES', 'PROPERTY_KINDS', 'PROPERTY_SUBCLASSES', 'ESIZES', 'UNITS'],
    coord: ['TFACE', 'TSOLID', 'VRTX', 'PVRTX'], conn: ['TRGL', 'TETRA'], special: ['*visible:', '*solid*color:']
  };
  const DESCRIPTOR = { code: 'str', name: 'str', description: 'dict', author: 'str', source: 'str', doi: 'str', license: 'str', 'creation datetime': 'date', 'publication datetime': 'date', meta_url: 'null' };
  const NA = new Set(['', '#N/A', '#N/A N/A', '#NA', '-1.#IND', '-1.#QNAN', '-NaN', '-nan', '1.#IND', '1.#QNAN', '<NA>', 'N/A', 'NA', 'NULL', 'NaN', 'None', 'n/a', 'nan', 'null']);
  const SYN = { deg: ['degree', 'degrees', '°', 'gradi', 'grado', 'grad', 'deg.', 'dec', 'deg '], mm: ['millimetri', 'millimetro', 'millimeter', 'millimeters', 'millimetre', 'millimetres', 'mm.'] };
  const isNA = v => v === undefined || NA.has(v);

  /* ---------- utilità ---------- */
  const base = p => p.split(/[\\/]/).pop();
  const lev = (a, b) => { a = a.toLowerCase(); b = b.toLowerCase(); const m = a.length, n = b.length; if (!m) return n; if (!n) return m; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; };
  const list = (arr, n = 5) => arr.slice(0, n).map(x => "'" + x + "'").join(', ') + (arr.length > n ? ' e altri ' + (arr.length - n) : '');
  const rowsTxt = (arr, n = 5) => arr.slice(0, n).join(', ') + (arr.length > n ? ' e altre ' + (arr.length - n) : '');

  function decode(bytes) {
    const bom = bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF;
    try { return { text: new TextDecoder('utf-8', { fatal: true }).decode(bom ? bytes.subarray(3) : bytes), utf8: true, bom }; }
    catch (e) { return { text: new TextDecoder('windows-1252').decode(bytes), utf8: false, bom: false }; }
  }

  function parseCSV(text, sep) {
    const rows = []; let row = [], f = '', q = false, i = 0, line = 1; const starts = [1];
    while (i < text.length) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else { if (c === '\n') line++; f += c; } }
      else if (c === '"' && f === '') q = true;
      else if (c === sep) { row.push(f); f = ''; }
      else if (c === '\r') { /* ignorato */ }
      else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; line++; starts.push(line); }
      else f += c;
      i++;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); } else starts.pop();
    return { rows, lines: starts };
  }

  /* ---------- GOCAD ---------- */
  function parseTS(text) {
    const objs = []; let cur = null; const lines = text.split(/\r?\n/);
    const close = () => { if (cur && cur.name !== null) objs.push(cur); };
    for (let n = 0; n < lines.length; n++) {
      const s = lines[n].trim();
      if (s.startsWith('GOCAD ')) { close(); cur = { name: null, line: n + 1, ids: [], xyz: [], tri: [], tet: [], bad: [] }; }
      else if (!cur) continue;
      else if (s.startsWith('name:')) { if (cur.name === null) cur.name = s.split('name:')[1].trim(); }
      else if (s.startsWith('VRTX') || s.startsWith('PVRTX')) { const p = s.split(/\s+/); if (p.length >= 5) { const id = Number(p[1]), x = Number(p[2]), y = Number(p[3]), z = Number(p[4]); if (Number.isInteger(id) && [x, y, z].every(Number.isFinite)) { cur.ids.push(id); cur.xyz.push(x, y, z); } else cur.bad.push(n + 1); } }
      else if (s.startsWith('TRGL')) { const p = s.split(/\s+/); if (p.length >= 4) { const t = [Number(p[1]), Number(p[2]), Number(p[3])]; if (t.every(Number.isInteger)) cur.tri.push(t); else cur.bad.push(n + 1); } }
      else if (s.startsWith('TETRA')) { const p = s.split(/\s+/); if (p.length >= 5) { const t = [1, 2, 3, 4].map(k => Number(p[k])); if (t.every(Number.isInteger)) cur.tet.push(t); else cur.bad.push(n + 1); } }
    }
    close();
    return objs;
  }

  function checkKeywords(text) {
    const errs = [], seen = new Set(); let sec = null;
    const sw = (s, arr) => arr.some(k => s.startsWith(k));
    const lines = text.split(/\r?\n/);
    for (let n = 0; n < lines.length; n++) {
      const s = lines[n].trim();
      if (!s || ['{', '}', '#', '//'].some(c => s.startsWith(c)) || ['END', 'PROPERTIES', 'ESIZES'].includes(s)) continue;
      if (sw(s, KW.special)) continue;
      if (s.startsWith('GOCAD')) sec = 'header'; else if (sw(s, KW.coord)) sec = 'coord'; else if (sw(s, KW.conn)) sec = 'conn'; else if (s.startsWith('END')) sec = null;
      const w = s.split(/\s+/)[0];
      const allowed = sec === 'header' ? KW.header : sec === 'coord' ? KW.coord : sec === 'conn' ? KW.conn : null;
      const where = { header: "nell'intestazione", coord: 'tra le coordinate', conn: 'nella connettività' }[sec];
      if (allowed && !sw(s, allowed)) { const k = sec + w; if (!seen.has(k)) { seen.add(k); errs.push({ w, line: n + 1, msg: `Parola chiave non valida ${where}: '${w}'` }); } }
      if (!sw(s, KW.header.concat(KW.coord, KW.conn, KW.special)) && !sw(s, ['*', 'PROPERTY', 'SOLID']) && !seen.has('?' + w) && !(allowed && seen.has(sec + w))) { seen.add('?' + w); errs.push({ w, line: n + 1, msg: `Parola chiave sconosciuta: '${w}'` }); }
    }
    return errs;
  }

  /* ---------- verifica ---------- */
  function validate(input, D) {
    // input: array di {path, bytes}
    const R = { sections: [], files: {}, surfaces: [], tables: {}, stats: { err: 0, warn: 0, ok: 0 }, fixes: [] };
    const sec = (id, title, desc) => { const s = { id, title, desc, items: [] }; R.sections.push(s); return s; };
    const add = (s, level, file, msg, extra) => { s.items.push(Object.assign({ level, file, msg }, extra || {})); R.stats[level]++; if (file) { const f = R.files[file] || (R.files[file] = {}); f[s.id] = f[s.id] === 'err' || level === 'err' ? 'err' : (f[s.id] === 'warn' || level === 'warn' ? 'warn' : 'ok'); } };

    const byName = {}, extra = [];
    for (const f of input) { const b = base(f.path); if (!b || b.startsWith('.') || /__MACOSX/.test(f.path)) continue; if (byName[b]) extra.push({ name: b, dup: true }); else byName[b] = f; }

    /* 1. file */
    const s1 = sec('file', 'File obbligatori', 'Gli 11 file richiesti, con i nomi esatti, nella stessa cartella.');
    const others = Object.keys(byName).filter(n => !REQUIRED.includes(n));
    for (const r of REQUIRED) {
      if (byName[r]) { add(s1, 'ok', r, 'Presente'); continue; }
      const sim = others.filter(o => o.toLowerCase() === r.toLowerCase() || lev(o, r) <= 3).slice(0, 3);
      add(s1, 'err', r, 'File mancante' + (sim.length ? `. Forse è ${list(sim)}? Rinominalo esattamente "${r}".` : ''), { fix: sim.length === 1 ? { rename: [sim[0], r] } : null });
    }
    others.forEach(o => add(s1, 'warn', null, `File non previsto: '${o}'. Non serve al visualizzatore: puoi toglierlo dal pacchetto.`));
    extra.filter(e => e.dup).forEach(e => add(s1, 'warn', e.name, `Ci sono due file chiamati '${e.name}' in cartelle diverse: viene usato il primo.`));

    const txt = {};
    for (const n of REQUIRED) if (byName[n]) txt[n] = decode(byName[n].bytes);

    /* 2. codifica */
    const s2 = sec('codifica', 'Codifica e fine riga', 'File in UTF-8 senza BOM e con terminazioni di riga LF (stile Unix).');
    for (const n of REQUIRED.filter(n => n.endsWith('.csv') && txt[n])) {
      const t = txt[n], crlf = /\r\n/.test(t.text); let ok = true;
      if (!t.utf8) { ok = false; add(s2, 'err', n, 'Non è UTF-8 (sembra Windows-1252 o Latin-1). Salvalo come "CSV UTF-8".', { fix: { recode: n } }); }
      if (t.bom) { ok = false; add(s2, 'err', n, 'UTF-8 con BOM: la prima colonna verrebbe letta come "\\ufeffid". Salvalo senza BOM.', { fix: { bom: n } }); }
      if (crlf) { ok = false; add(s2, 'err', n, 'Terminazioni di riga CRLF (Windows): servono LF.', { fix: { crlf: n } }); }
      if (ok) add(s2, 'ok', n, 'UTF-8, LF');
    }
    for (const n of REQUIRED.filter(n => !n.endsWith('.csv') && txt[n])) { const t = txt[n]; if (!t.utf8 || t.bom) add(s2, 'warn', n, (t.utf8 ? 'UTF-8 con BOM' : 'Non è UTF-8') + '. Il notebook controlla solo i CSV, ma conviene salvarlo in UTF-8 senza BOM.', { extra: true }); }

    /* 3. struttura CSV */
    const s3 = sec('struttura', 'Struttura dei CSV', 'Separatore virgola, colonne previste, stesso numero di campi in ogni riga, lunghezza massima di codici e nomi.');
    const T = {};
    for (const [n, spec] of Object.entries(CSV)) {
      if (!txt[n]) continue;
      const text = txt[n].text.replace(/^﻿/, ''), first = text.split('\n').slice(0, 3).join('\n');
      let sep = ',';
      if (!first.includes(',')) { if (first.includes(';')) { sep = ';'; add(s3, 'err', n, "Separatore errato: trovato ';' invece di ','.", { fix: { sep: [n, ';'] } }); } else if (first.includes('\t')) { sep = '\t'; add(s3, 'err', n, "Separatore errato: trovato tabulazione invece di ','.", { fix: { sep: [n, '\t'] } }); } else add(s3, 'err', n, 'Separatore non riconosciuto o mancante.'); }
      const p = parseCSV(text, ','), hdr = (p.rows[0] || []).map(h => h);
      const pv = sep === ',' ? p : parseCSV(text, sep), H = (pv.rows[0] || []).map(h => h.trim());
      const data = pv.rows.slice(1).map((r, i) => ({ r, line: pv.lines[i + 1] || i + 2 })).filter(o => !(o.r.length === 1 && o.r[0] === ''));
      const obj = data.map(o => { const m = { _line: o.line }; H.forEach((h, k) => m[h] = o.r[k] === undefined ? undefined : o.r[k]); return m; });
      T[n] = { H, rows: obj, raw: hdr };
      const miss = spec.cols.filter(c => !hdr.includes(c)), ext = hdr.filter(c => !spec.cols.includes(c));
      if (miss.length) add(s3, 'err', n, 'Campi mancanti: ' + miss.join(', ') + (ext.length ? '' : '.'));
      if (ext.length) add(s3, 'err', n, 'Campi non attesi: ' + ext.map(e => JSON.stringify(e)).join(', ') + (ext.some(e => e !== e.trim()) ? '. Attenzione agli spazi nei nomi delle colonne.' : '.'));
      if (!miss.length && !ext.length && hdr.join() !== spec.cols.join()) add(s3, 'warn', n, "Le colonne ci sono tutte ma in un ordine diverso da quello delle specifiche. Il notebook lo accetta; per sicurezza usa l'ordine del modello.", { extra: true });
      const bad = []; p.rows.slice(1).forEach((r, i) => { if (r.length !== spec.cols.length && !(i === p.rows.length - 2 && r.length === 1 && r[0] === '')) bad.push(`riga ${p.lines[i + 1]}: ${r.length === 1 && r[0] === '' ? 'vuota' : r.length + ' campi'}`); });
      if (bad.length) add(s3, 'err', n, `${bad.length} righe con numero di campi diverso da ${spec.cols.length} (${rowsTxt(bad)}).`);
      for (const [c, L] of Object.entries(spec.len)) {
        if (!H.includes(c)) continue;
        const long = obj.filter(o => String(isNA(o[c]) ? 'nan' : o[c]).length > L);
        if (long.length) add(s3, 'err', n, `Campo '${c}' più lungo di ${L} caratteri in ${long.length} righe (righe ${rowsTxt(long.map(o => o._line))}; es. ${list(long.map(o => o[c]), 3)}).`);
      }
      if (!R.files[n] || !R.files[n].struttura) add(s3, 'ok', n, `${obj.length} righe, ${H.length} colonne`);
    }
    R.tables = T;

    /* 4. valori numerici */
    const s4 = sec('numeri', 'Valori numerici e unità', 'Giaciture intere in gradi (deg), rigetti decimali in millimetri (mm), rake e pitch interi in gradi.');
    const num = v => !isNA(v) && /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(v.trim());
    const intLike = v => num(v) && Number.isInteger(Number(v));
    const numCheck = (n, fields, test, what, uomFields, uom) => {
      const t = T[n]; if (!t) return; let errs = 0;
      for (const c of fields) { if (!t.H.includes(c)) continue; const b = t.rows.filter(o => !isNA(o[c]) && !test(o[c])); if (b.length) { errs++; add(s4, 'err', n, `Campo '${c}': ${b.length} valori non validi, devono essere ${what} o vuoti (${list(b.map(o => o[c]))}; righe ${rowsTxt(b.map(o => o._line), 10)}).`); } }
      for (const c of uomFields) { if (!t.H.includes(c)) continue; const b = t.rows.filter(o => !isNA(o[c]) && o[c].toUpperCase() !== uom.toUpperCase()); if (b.length) { errs++; const syn = SYN[uom], m = {}; b.forEach(o => { if (syn.includes(o[c].trim().toLowerCase())) m[o[c]] = uom; }); const ok = b.every(o => m[o[c]]); add(s4, 'err', n, `Campo '${c}': ${b.length} valori non validi, deve essere '${uom}' (${list(b.map(o => o[c]))}; righe ${rowsTxt(b.map(o => o._line), 10)}).`, ok ? { fix: { replace: [n, c, m] } } : null); } }
      for (const c of uomFields) { if (t.H.includes(c) && t.rows.length && t.rows.every(o => isNA(o[c]))) { errs++; add(s4, 'err', n, `La colonna '${c}' è completamente vuota: il notebook non riesce a leggerla e si ferma ("Can only use .str accessor"). Scrivi '${uom}' almeno in una riga, anche dove il valore manca.`, { fix: { fillUom: [n, c, uom] } }); } }
      return errs;
    };
    for (const n of ['main_fault_derived_attributes.csv', 'main_horizon_derived_attributes.csv']) {
      if (!T[n]) continue;
      const e = numCheck(n, ['mean_dip_azimuth', 'mean_dip', 'mean_strike'], intLike, 'numeri interi', ['mean_dip_azimuth_uom', 'mean_dip_uom', 'mean_strike_uom'], 'deg');
      const rng = [['mean_dip', 0, 90], ['mean_dip_azimuth', 0, 360], ['mean_strike', 0, 360]];
      for (const [c, a, b] of rng) { const o = T[n].rows.filter(r => num(r[c]) && (Number(r[c]) < a || Number(r[c]) > b)); if (o.length) add(s4, 'warn', n, `Campo '${c}': ${o.length} valori fuori dall'intervallo ${a}–${b} gradi (righe ${rowsTxt(o.map(r => r._line))}).`, { extra: true }); }
      if (!e) add(s4, 'ok', n, 'Giaciture e unità corrette');
    }
    {
      const n = 'main_fault_kinematics_attributes.csv';
      if (T[n]) {
        const fl = ['net_slip', 'hor_throw', 'ver_throw', 'str_slip', 'heave', 'dip_slip'];
        let e = numCheck(n, fl, num, 'numeri decimali', ['net_slip_uom', 'hor_throw_uom', 'ver_throw_uom', 'str_slip_uom', 'heave_uom', 'dip_slip_uom'], 'mm');
        e += numCheck(n, ['rake', 'pitch'], intLike, 'numeri interi', ['rake_uom', 'pitch_uom'], 'deg');
        const q = fl.filter(c => T[n].H.includes(c) && T[n].rows.length && T[n].rows.every(o => !isNA(o[c]) && /^[+-]?\d+$/.test(o[c].trim())));
        if (q.length) add(s4, 'err', n, `Le colonne ${q.join(', ')} contengono solo numeri interi senza celle vuote: il notebook le legge come interi e le rifiuta ("devono essere float"). Scrivi i valori con il decimale (es. 120.0).`, { fix: { decimals: [n, q] } });
        const rk = T[n].rows.filter(r => num(r.rake) && Math.abs(Number(r.rake)) > 180);
        if (rk.length) add(s4, 'warn', n, `rake fuori dall'intervallo −180/+180 in ${rk.length} righe (righe ${rowsTxt(rk.map(r => r._line))}).`, { extra: true });
        if (!e) add(s4, 'ok', n, 'Rigetti, rake, pitch e unità corretti');
      }
    }

    /* 5. booleani */
    const s5 = sec('booleani', 'Campi vero/falso', 'active_fault, seismogenic_fault e capable_fault ammettono solo TRUE, FALSE o ND.');
    for (const [n, cols] of Object.entries(BOOL)) {
      const t = T[n]; if (!t) continue; let e = 0;
      for (const c of cols) { if (!t.H.includes(c)) continue; const b = t.rows.filter(o => !['TRUE', 'FALSE', 'ND'].includes(String(o[c] === undefined ? '' : o[c]).trim().toUpperCase()) || isNA(o[c])); if (b.length) { e++; add(s5, 'err', n, `Colonna '${c}': ${b.length} valori non validi (${list(b.map(o => isNA(o[c]) ? '(vuoto)' : o[c]))}; righe ${rowsTxt(b.map(o => o._line))}). Usa TRUE, FALSE o ND.`); } }
      if (!e) add(s5, 'ok', n, 'Valori ammessi');
    }

    /* 6. ID */
    const s6 = sec('id', 'Identificativi', 'Formato PREFISSO_XXXX_XXX (FLT, SRF, UNT), ID univoci, stessi ID nei file dello stesso gruppo.');
    const idSets = {};
    for (const [n, cols] of Object.entries(IDS)) {
      const t = T[n]; if (!t) continue; let e = 0;
      for (const [c, pfx] of Object.entries(cols)) {
        if (!t.H.includes(c)) { add(s6, 'err', n, `Colonna '${c}' non trovata.`); e++; continue; }
        const re = new RegExp('^' + pfx + '_\\d{4}_\\d{3}$'), bad = [];
        for (const o of t.rows) {
          const v = isNA(o[c]) ? 'nan' : o[c];
          if (n === 'main_unit_attributes.csv' && c !== 'id' && ['dem', 'nd', 'ND'].includes(v)) { add(s6, 'warn', n, `'${v}' in ${c} (riga ${o._line}): ammesso come avviso.`); continue; }
          if (n === 'main_horizon_attributes.csv' && c !== 'id' && v.toLowerCase() === 'nd') { add(s6, 'warn', n, `'${v}' in ${c} (riga ${o._line}): ammesso come avviso.`); continue; }
          if (n === 'main_horizon_attributes.csv' && c !== 'id' && v === 'dem') { add(s6, 'err', n, `'dem' non è ammesso in ${c} (riga ${o._line}).`); e++; continue; }
          if (!re.test(v)) bad.push(o);
        }
        if (bad.length) { e++; add(s6, 'err', n, `Colonna '${c}': ${bad.length} ID con formato non valido, atteso ${pfx}_XXXX_XXX (${bad.slice(0, 5).map(o => `riga ${o._line}: '${isNA(o[c]) ? '' : o[c]}'`).join(', ')}${bad.length > 5 ? ' e altri ' + (bad.length - 5) : ''}).`); }
        if (c === 'id') {
          const vals = t.rows.map(o => isNA(o.id) ? 'nan' : o.id), seen = new Set(), dup = new Set();
          vals.forEach(v => seen.has(v) ? dup.add(v) : seen.add(v));
          if (dup.size) { e++; add(s6, 'err', n, `Colonna 'id': ${dup.size} ID duplicati (${list([...dup])}).`); }
          idSets[n] = seen;
        }
      }
      if (!e) add(s6, 'ok', n, `${idSets[n] ? idSets[n].size : 0} ID validi e univoci`);
    }
    for (const [g, files] of Object.entries(GROUPS)) {
      const have = files.filter(f => idSets[f]); if (have.length < 2) continue;
      const ref = idSets[have[0]];
      for (const f of have.slice(1)) {
        const d = [...ref].filter(x => !idSets[f].has(x)).concat([...idSets[f]].filter(x => !ref.has(x)));
        if (d.length) add(s6, 'err', f, `Gli ID non corrispondono a quelli di ${have[0]}: ${d.length} differenze (${list(d)}).`);
      }
    }
    // extra: riferimenti a ID esistenti
    const srf = idSets['main_horizon_attributes.csv'], unt = idSets['main_unit_attributes.csv'];
    const refCheck = (n, cols, set, what) => { const t = T[n]; if (!t || !set) return; for (const c of cols) { if (!t.H.includes(c)) continue; const b = t.rows.filter(o => !isNA(o[c]) && /^[A-Z]{3}_\d{4}_\d{3}$/.test(o[c]) && !set.has(o[c])); if (b.length) add(s6, 'warn', n, `${c}: ${b.length} riferimenti a ${what} che non esistono (${list(b.map(o => o[c]))}; righe ${rowsTxt(b.map(o => o._line))}).`, { extra: true }); } };
    refCheck('main_unit_attributes.csv', ['id_surface_top', 'id_surface_bottom'], srf, 'superfici di main_horizon_attributes.csv');
    refCheck('main_horizon_attributes.csv', ['id_ref_unit_up', 'id_ref_unit_down'], unt, 'unità di main_unit_attributes.csv');

    /* 7. codici */
    const s7 = sec('codici', 'Codici dei vocabolari', 'Ogni campo codificato deve usare un codice delle codelist (per i colori, un numero della palette).');
    const near = (v, dom) => { const L = D.domains[dom] || []; return L.map(c => [c, lev(v, c)]).sort((a, b) => a[1] - b[1]).slice(0, 3).filter(x => x[1] <= Math.max(2, v.length / 2)).map(x => x[0]); };
    for (const [n, cols] of Object.entries(CODES)) {
      const t = T[n]; if (!t) continue; let e = 0;
      for (const c of cols) {
        if (!t.H.includes(c)) { add(s7, 'err', n, `Colonna '${c}' non trovata.`); e++; continue; }
        const dom = D.domains[c]; if (!dom) continue;
        const isColor = c.startsWith('color_');
        const valid = new Set(dom.map(x => isColor ? String(parseInt(x, 10)) : x.trim().toLowerCase()));
        const vals = t.rows.filter(o => !isNA(o[c]));
        if (isColor) { const nn = vals.filter(o => !intLike(o[c])); if (nn.length) { e++; add(s7, 'err', n, `Colonna '${c}': valori non convertibili in numero intero (${list(nn.map(o => o[c]))}).`); continue; } }
        const b = vals.filter(o => !valid.has(isColor ? String(Number(o[c])) : o[c].trim().toLowerCase()));
        if (b.length) {
          e++; const u = [...new Set(b.map(o => o[c]))];
          const sug = isColor ? '' : u.slice(0, 3).map(v => { const s = near(v.trim(), c); return s.length ? `'${v}' → forse ${s.map(x => x + (D.labels[x] ? ' (' + D.labels[x][0] + ')' : '')).join(' o ')}` : ''; }).filter(Boolean).join('; ');
          const m = {}; if (!isColor) u.forEach(v => { const s1 = near(v.trim(), c); if (s1.length && lev(v.trim(), s1[0]) <= 2 && (s1.length === 1 || lev(v.trim(), s1[1]) > lev(v.trim(), s1[0]))) m[v] = s1[0]; });
          add(s7, 'err', n, `Colonna '${c}': ${b.length} valori non validi (righe ${rowsTxt(b.map(o => o._line))}; valori ${list(u)}).` + (sug ? ' ' + sug + '.' : ''), { codes: c, fix: u.every(v => m[v]) ? { replace: [n, c, m], guess: true } : null });
        }
      }
      if (!e) add(s7, 'ok', n, 'Tutti i codici sono nelle codelist');
    }
    // extra: code_model coerente
    const cms = new Set(); Object.values(T).forEach(t => t.rows.forEach(o => { if (!isNA(o.code_model)) cms.add(o.code_model.trim()); }));

    /* 8. GOCAD */
    const s8 = sec('gocad', 'Geometrie GOCAD', 'Sintassi e parole chiave TSurf, mesh coerenti, nomi degli oggetti uguali agli ID dei CSV.');
    const bbox = {};
    for (const n of ['dem.ts', 'faults.ts', 'horizons.ts', 'units.ts']) {
      if (!txt[n]) continue;
      const text = txt[n].text, objs = parseTS(text); let e = 0;
      if (!objs.length) { add(s8, 'err', n, "Nessun oggetto GOCAD con 'name:' trovato."); continue; }
      for (const k of checkKeywords(text).slice(0, 20)) { e++; add(s8, 'err', n, `${k.msg} (riga ${k.line}).`); }
      let nv = 0, nt = 0; const bb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (const o of objs) {
        nv += o.ids.length; nt += o.tri.length;
        if (o.bad.length) { e++; add(s8, 'err', n, `${o.name}: ${o.bad.length} righe di vertici o triangoli non leggibili (righe ${rowsTxt(o.bad)}).`); }
        if (!o.ids.length) { e++; add(s8, 'err', n, `${o.name}: nessun vertice definito.`); continue; }
        if (!o.tri.length && !o.tet.length) { e++; add(s8, 'err', n, `${o.name}: nessun triangolo o tetraedro definito.`); }
        const ids = new Map(o.ids.map((id, k) => [id, k]));
        const miss = o.tri.filter(t => !t.every(v => ids.has(v))), degen = o.tri.filter(t => t[0] === t[1] || t[0] === t[2] || t[1] === t[2]);
        const tmiss = o.tet.filter(t => !t.every(v => ids.has(v))), tdeg = o.tet.filter(t => new Set(t).size < 4);
        if (miss.length) { e++; add(s8, 'err', n, `${o.name}: ${miss.length} triangoli usano vertici inesistenti (es. ${miss.slice(0, 3).map(t => '(' + t.join(', ') + ')').join(', ')}).`); }
        if (degen.length) { e++; add(s8, 'err', n, `${o.name}: ${degen.length} triangoli con vertici ripetuti (es. ${degen.slice(0, 3).map(t => '(' + t.join(', ') + ')').join(', ')}).`); }
        if (tmiss.length) { e++; add(s8, 'err', n, `${o.name}: ${tmiss.length} tetraedri usano vertici inesistenti.`); }
        if (tdeg.length) { e++; add(s8, 'err', n, `${o.name}: ${tdeg.length} tetraedri con vertici ripetuti.`); }
        const zs = new Set(); for (let k = 2; k < o.xyz.length && zs.size < 4; k += 3) zs.add(o.xyz[k]);
        if (zs.size < 4) add(s8, 'warn', n, `${o.name}: meno di 4 quote diverse, la geometria potrebbe non essere valida.`);
        for (let k = 0; k < o.xyz.length; k += 3) { for (let a = 0; a < 3; a++) { const v = o.xyz[k + a]; if (v < bb[a]) bb[a] = v; if (v > bb[a + 3]) bb[a + 3] = v; } }
        const idx = []; for (const t of o.tri) if (t.every(v => ids.has(v)) && !(t[0] === t[1] || t[0] === t[2] || t[1] === t[2])) idx.push(ids.get(t[0]), ids.get(t[1]), ids.get(t[2]));
        R.surfaces.push({ file: n, name: o.name, xyz: o.xyz, idx });
      }
      bbox[n] = bb;
      const sp = GOCAD[n];
      if (sp) {
        const re = new RegExp('^' + sp.pfx + '_\\d{4}_\\d{3}$'), names = objs.map(o => o.name);
        const badN = names.filter(x => !re.test(x)); if (badN.length) { e++; add(s8, 'err', n, `${badN.length} nomi di oggetto con formato non valido, atteso ${sp.pfx}_XXXX_XXX (${list(badN)}).`); }
        const seen = new Set(), dup = new Set(); names.forEach(x => seen.has(x) ? dup.add(x) : seen.add(x));
        if (dup.size) { e++; add(s8, 'err', n, `Oggetti con lo stesso nome: ${list([...dup])}.`); }
        const csvIds = T[sp.csv] ? new Set(T[sp.csv].rows.map(o => String(o[T[sp.csv].H[0]]))) : null;
        if (csvIds) {
          const good = new Set(names.filter(x => re.test(x)));
          const onlyG = [...good].filter(x => !csvIds.has(x)).sort(), onlyC = [...csvIds].filter(x => !good.has(x)).sort();
          if (onlyG.length) { e++; add(s8, 'err', n, `${onlyG.length} ID presenti nel GOCAD ma non in ${sp.csv}: ${list(onlyG, 3)}.`); }
          if (onlyC.length) add(s8, 'warn', n, `${onlyC.length} ID presenti in ${sp.csv} ma non nel GOCAD: ${list(onlyC, 3)}.`);
        }
      }
      if (!e) add(s8, 'ok', n, `${objs.length} oggetti, ${nv.toLocaleString('it-IT')} vertici, ${nt.toLocaleString('it-IT')} triangoli`);
    }
    // extra: estensioni coerenti
    if (bbox['dem.ts']) {
      const d = bbox['dem.ts'], w = Math.max(d[3] - d[0], d[4] - d[1]);
      for (const n of ['faults.ts', 'horizons.ts', 'units.ts']) { const b = bbox[n]; if (!b) continue;
        if (b[0] > d[3] + w || b[3] < d[0] - w || b[1] > d[4] + w || b[4] < d[1] - w) add(s8, 'warn', n, `L'estensione in pianta è lontana da quella del DEM: controlla che i file usino lo stesso sistema di riferimento.`, { extra: true });
        else if (b[5] > d[5] + (d[5] - d[2]) * 0.05 + 1) add(s8, 'warn', n, `Alcune superfici superano la quota massima del DEM di ${Math.round(b[5] - d[5])} m: verifica che siano tagliate dalla topografia.`, { extra: true }); }
    }
    R.bbox = bbox;

    /* 9. descriptor */
    const s9 = sec('descriptor', 'Metadati (descriptor.json)', 'Tutti i campi obbligatori, date in formato ISO 8601, meta_url uguale a null.');
    if (txt['descriptor.json']) {
      let j = null; try { j = JSON.parse(txt['descriptor.json'].text.replace(/^﻿/, '')); } catch (e) { add(s9, 'err', 'descriptor.json', 'JSON non valido: ' + e.message); }
      if (j && (typeof j !== 'object' || Array.isArray(j))) { add(s9, 'err', 'descriptor.json', 'Il file deve contenere un oggetto JSON { … }.'); j = null; }
      if (j) {
        let e = 0;
        const iso = v => /^\d{4}-\d{2}-\d{2}([T ]\d{2}(:\d{2}(:\d{2}(\.\d{1,6})?)?)?)?(Z|[+-]\d{2}:?\d{2})?$/.test(v) && !isNaN(Date.parse(v.slice(0, 10)));
        for (const [k, ty] of Object.entries(DESCRIPTOR)) {
          if (!(k in j)) { e++; add(s9, 'err', 'descriptor.json', `Campo obbligatorio mancante: '${k}'.`); continue; }
          const v = j[k];
          if (ty === 'date') { if (typeof v !== 'string') { e++; add(s9, 'err', 'descriptor.json', `'${k}': deve essere una stringa con data ISO (es. 2025-06-30T00:00:00).`); } else if (!iso(v)) { e++; const d = v.trim().match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/); const to = d ? `${d[3]}-${d[2].padStart(2, '0')}-${d[1].padStart(2, '0')}T00:00:00` : null; add(s9, 'err', 'descriptor.json', `'${k}': formato data non valido ('${v}'). Usa AAAA-MM-GG o AAAA-MM-GGThh:mm:ss.` + (to ? ` Diventerebbe ${to}.` : ''), to ? { fix: { json: [k, to] } } : null); } }
          else if (ty === 'null') { if (v !== null) { e++; add(s9, 'err', 'descriptor.json', `'${k}': deve essere null.`, v === '' ? { fix: { json: [k, null] } } : null); } }
          else if (ty === 'dict') { if (!v || typeof v !== 'object' || Array.isArray(v)) { e++; add(s9, 'err', 'descriptor.json', `Tipo errato in '${k}': atteso un oggetto { … }, trovato ${Array.isArray(v) ? 'una lista' : typeof v === 'string' ? 'una stringa' : String(v)}.`); } }
          else if (typeof v !== 'string') { e++; add(s9, 'err', 'descriptor.json', `Tipo errato in '${k}': attesa una stringa.`); }
        }
        Object.keys(j).filter(k => !(k in DESCRIPTOR)).forEach(k => add(s9, 'warn', 'descriptor.json', `Campo non previsto: '${k}'.`));
        if (typeof j.code === 'string' && cms.size && ![...cms].every(c => c === j.code)) add(s9, 'warn', 'descriptor.json', `Il code del descriptor ('${j.code}') è diverso dal code_model dei CSV (${list([...cms])}).`, { extra: true });
        if (!e) add(s9, 'ok', 'descriptor.json', 'Struttura corretta');
        R.descriptor = j;
      }
    }
    if (cms.size > 1) add(s3, 'warn', null, `Nei CSV ci sono più valori di code_model: ${list([...cms])}. Di solito il pacchetto descrive un solo modello.`, { extra: true });

    R.verdict = !REQUIRED.every(r => byName[r]) || R.stats.err ? 'err' : (R.stats.warn ? 'warn' : 'ok');
    R.names = byName;
    return R;
  }

  /* ---------- correzioni automatiche ---------- */
  function fix(input, R) {
    const out = {}, log = [];
    for (const f of input) { const b = base(f.path); if (b && !b.startsWith('.') && !/__MACOSX/.test(f.path) && !out[b]) out[b] = f.bytes; }
    const all = R.sections.flatMap(s => s.items).filter(i => i.fix);
    for (const it of all) if (it.fix.rename) { const [a, b] = it.fix.rename; if (out[a] && !out[b]) { out[b] = out[a]; delete out[a]; log.push(`Rinominato '${a}' in '${b}'.`); } }
    const enc = new TextEncoder();
    for (const n of Object.keys(out).filter(n => n.endsWith('.csv') || n.endsWith('.ts') || n.endsWith('.json'))) {
      const d = decode(out[n]); let t = d.text; const ch = [];
      if (!d.utf8) ch.push('convertito in UTF-8'); if (d.bom) ch.push('tolto il BOM');
      if (/\r\n?/.test(t)) { t = t.replace(/\r\n?/g, '\n'); ch.push('fine riga LF'); }
      if (n.endsWith('.csv')) {
        const sepFix = all.find(i => i.fix.sep && i.fix.sep[0] === n);
        if (sepFix) { const p = parseCSV(t, sepFix.fix.sep[1]); t = p.rows.map(r => r.map(v => /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v).join(',')).join('\n') + '\n'; ch.push('separatore virgola'); }
        const fu = all.filter(i => i.fix.fillUom && i.fix.fillUom[0] === n);
        if (fu.length) { const p = parseCSV(t, ','), H = p.rows[0]; fu.forEach(i => { const k = H.indexOf(i.fix.fillUom[1]); p.rows.slice(1).forEach(r => { if (r.length > k && !(r[k] || '').trim()) r[k] = i.fix.fillUom[2]; }); }); t = p.rows.map(r => r.join(',')).join('\n') + '\n'; ch.push('unità di misura nelle colonne vuote'); }
        const rp = all.filter(i => i.fix.replace && i.fix.replace[0] === n);
        if (rp.length) { const p = parseCSV(t, ','), H = p.rows[0]; rp.forEach(i => { const k = H.indexOf(i.fix.replace[1]), m = i.fix.replace[2]; p.rows.slice(1).forEach(r => { if (r[k] in m) r[k] = m[r[k]]; }); ch.push(Object.entries(m).map(([a, b]) => `${i.fix.replace[1]} '${a}' → '${b}'`).join(', ')); }); t = p.rows.map(r => r.map(v => /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v).join(',')).join('\n') + '\n'; }
        const dec = all.find(i => i.fix.decimals && i.fix.decimals[0] === n);
        if (dec) { const p = parseCSV(t, ','), H = p.rows[0]; const ks = dec.fix.decimals[1].map(c => H.indexOf(c)); p.rows.slice(1).forEach(r => ks.forEach(k => { if (/^[+-]?\d+$/.test((r[k] || '').trim())) r[k] = r[k].trim() + '.0'; })); t = p.rows.map(r => r.join(',')).join('\n') + '\n'; ch.push('rigetti con decimale'); }
      }
      if (n === 'descriptor.json') { const js = all.filter(i => i.fix.json); if (js.length) { try { const j = JSON.parse(t.replace(/^\ufeff/, '')); js.forEach(i => { j[i.fix.json[0]] = i.fix.json[1]; ch.push(`${i.fix.json[0]} = ${JSON.stringify(i.fix.json[1])}`); }); t = JSON.stringify(j, null, 2) + '\n'; } catch (e) { } } }
      if (ch.length) { out[n] = enc.encode(t); log.push(`${n}: ${ch.join(', ')}.`); }
    }
    return { files: out, log };
  }

  function report(R, meta) {
    const L = [], ico = { ok: '✅', warn: '⚠️', err: '❌' };
    L.push('VERIFICA PACCHETTO GEO-IT3D', '='.repeat(60), `Pacchetto: ${meta.name}`, `Data: ${meta.date}`, `Esito: ${R.verdict === 'ok' ? 'PRONTO' : R.verdict === 'warn' ? 'PRONTO CON AVVISI' : 'DA CORREGGERE'}`, `Errori: ${R.stats.err}   Avvisi: ${R.stats.warn}   Verifiche superate: ${R.stats.ok}`, '');
    for (const s of R.sections) { L.push('-'.repeat(60), s.title.toUpperCase(), '-'.repeat(60)); for (const i of s.items) L.push(`${ico[i.level]} ${i.file ? i.file + ': ' : ''}${i.msg}${i.extra ? ' [verifica aggiuntiva]' : ''}`); L.push(''); }
    L.push('Le voci [verifica aggiuntiva] non fanno parte di check-GeoIT3D-model: sono consigli.');
    return L.join('\n');
  }

  function templates() {
    const o = {}; for (const [n, s] of Object.entries(CSV)) o[n] = s.cols.join(',') + '\n';
    o['descriptor.json'] = JSON.stringify({ code: 'XXXX', name: '', description: {}, author: '', source: '', doi: '', license: '', 'creation datetime': '2025-01-01T00:00:00', 'publication datetime': '2025-01-01T00:00:00', meta_url: null }, null, 2) + '\n';
    return o;
  }

  const API = { validate, fix, report, templates, parseTS, parseCSV, decode, base, lev, REQUIRED, CSV, CODES, BOOL, IDS, DESCRIPTOR };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.GeoCheck = API;
})(typeof self !== 'undefined' ? self : this);
