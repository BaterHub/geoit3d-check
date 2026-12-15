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
  // file facoltativi letti da Geo-IT3D (linee guida §3.3): punti di misura dei parametri delle unità
  const OPTIONAL = {
    'main_unit_additional_attributes.csv': ['id', 'elm_number', 'elm_temperature', 'elm_temperature_uom', 'elm_density', 'elm_density_uom', 'elm_vp', 'elm_vp_uom', 'elm_vs', 'elm_vs_uom'],
    'main_unit_additional_attributes_coordinates.csv': ['id', 'elm_number', 'elm_longitude', 'elm_latitude', 'elm_depth', 'elm_depth_uom']
  };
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
      // ATOM id rif: nuovo vertice che riusa le coordinate del vertice rif
      else if (/^P?ATOM\b/.test(s)) { const p = s.split(/\s+/), id = Number(p[1]), ref = Number(p[2]), k = cur.ids.indexOf(ref); if (Number.isInteger(id) && k >= 0) { cur.ids.push(id); cur.xyz.push(cur.xyz[3 * k], cur.xyz[3 * k + 1], cur.xyz[3 * k + 2]); cur.atoms = (cur.atoms || 0) + 1; } else cur.bad.push(n + 1); }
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
      const where = { header: "nell'intestazione dell'oggetto", coord: 'fra i vertici (VRTX)', conn: 'fra i triangoli (TRGL)' }[sec];
      if (allowed && !sw(s, allowed)) { const k = sec + w; if (!seen.has(k)) { seen.add(k); errs.push({ w, line: n + 1, msg: `la riga comincia con '${w}', che non è ammesso ${where}` }); } }
      if (!sw(s, KW.header.concat(KW.coord, KW.conn, KW.special)) && !sw(s, ['*', 'PROPERTY', 'SOLID']) && !seen.has('?' + w) && !(allowed && seen.has(sec + w))) { seen.add('?' + w); errs.push({ w, line: n + 1, msg: `la riga comincia con '${w}', che non fa parte del formato TSurf previsto` }); }
    }
    return errs;
  }

  // come rimediare a una riga non ammessa in un file .ts
  function keywordHelp(w, line) {
    if (/^P?ATOM$/.test(w)) return 'ATOM richiama un vertice già scritto in un altro punto del file. Va sostituita con una riga VRTX con le stesse coordinate.';
    if (/^(BSTONE|BORDER)$/.test(w)) return `${w} descrive il bordo della superficie: non serve per la consegna. Cancella tutte le righe che cominciano con ${w}.`;
    if (/^(ILINE|PLINE|SEG)$/.test(w)) return 'Sono righe di una polilinea (PLine), non di una superficie: esporta l\'oggetto come superficie TSurf.';
    return `Apri il file con un editor di testo e vai alla riga ${line}. Se è una riga in più aggiunta dal software, cancellala; altrimenti esporta di nuovo la superficie come GOCAD TSurf in formato testo, senza proprietà aggiuntive.`;
  }

  /* ---------- verifica ---------- */
  // linee guida ISPRA "Struttura della Banca Dati nazionale dei modelli geologici 3D" (doi 10.15161/oar.it/vyn6s-4ra91):
  // pagina della descrizione di ogni tabella CSV e tabella dei codici di ogni campo codificato
  const LG_CSV = { 'main_horizon_attributes.csv': ['§3.2', 10], 'main_horizon_derived_attributes.csv': ['§3.2', 16], 'main_fault_attributes.csv': ['§3.2', 16], 'main_fault_derived_attributes.csv': ['§3.2', 18], 'main_fault_kinematics_attributes.csv': ['§3.2', 18], 'main_unit_attributes.csv': ['§3.2', 20], 'main_unit_additional_attributes.csv': ['§3.3', 41], 'main_unit_additional_attributes_coordinates.csv': ['§3.3', 42] };
  // pagina in cui è descritto ogni campo (dove manca si usa la pagina della tabella)
  const LG_FIELD = {
    'main_horizon_attributes.csv': { id: 10, code_model: 11, name_surface: 11, name_model: 11, type_contact: 11, color_surface: 11, color_tone: 14, age_min_surface: 14, age_max_surface: 14, id_ref_unit_down: 15, evaluation_method: 15, observation_method: 15 },
    'main_horizon_derived_attributes.csv': { id: 16, code_model: 16, mean_dip_azimuth: 16, mean_dip_azimuth_uom: 16, mean_dip: 16, mean_dip_uom: 16, mean_strike: 16, mean_strike_uom: 16 },
    'main_fault_attributes.csv': { id: 16, code_model: 16, name_fault: 16, name_system: 17, type_fault: 17, color_fault: 17, color_tone: 17, evaluation_method: 17, active_fault: 18, seismogenic_fault: 18, capable_fault: 18 },
    'main_fault_derived_attributes.csv': { id: 18, code_model: 18, mean_dip_azimuth: 18, mean_dip_azimuth_uom: 18, mean_dip: 18, mean_dip_uom: 18, mean_strike: 18, mean_strike_uom: 18 },
    'main_fault_kinematics_attributes.csv': { id: 18, code_model: 18, net_slip: 19, net_slip_uom: 19, hor_throw: 19, hor_throw_uom: 19, ver_throw: 19, ver_throw_uom: 19, str_slip: 19, str_slip_uom: 19, heave: 19, heave_uom: 19, dip_slip: 19, dip_slip_uom: 19, rake: 19, rake_uom: 19, pitch: 19, pitch_uom: 19 },
    'main_unit_attributes.csv': { id: 20, name_unit: 21, name_model: 21, type_unit: 21, type_lithology_main: 21, color_unit: 36, color_tone: 36, id_surface_top: 36, id_surface_bottom: 36, age_up: 36, age_low: 36, type_event_process: 36, type_event_environment: 36 },
    'main_unit_additional_attributes.csv': { id: 41, elm_number: 41, elm_temperature: 41, elm_temperature_uom: 41, elm_density_uom: 42, elm_vp: 42, elm_vp_uom: 42, elm_vs: 42, elm_vs_uom: 42 },
    'main_unit_additional_attributes_coordinates.csv': { id: 42, elm_number: 42, elm_longitude: 42, elm_latitude: 42, elm_depth: 42, elm_depth_uom: 42 }
  };
  const LG_TAB = [
    [/\b(type_fault|color_fault)\b/, 'Tabella 5 (Type of faults)', 17],
    [/\btype_contact\b/, 'Tabella 1 (Contact types)', 11],
    [/\b(color_surface|color_unit|age_\w+)\b|\betà/, 'Tabella 2 (Colors for geochronology)', 12],
    [/litolog|rocc[ei]a? (plutonic|vulcanic|metamorfic)/i, 'Tabella 7 (Lithounit types)', 22],
    [/\bevaluation_method\b/, 'Tabella 3 (Evaluation method)', 15],
    [/\bobservation_method\b/, 'Tabella 4 (Observation method)', 15],
    [/\btype_unit\b/, 'Tabella 6 (Type geologic units)', 21],
    [/\btype_lithology_\w+/, 'Tabella 7 (Lithounit types)', 22],
    [/\btype_event_process\b/, 'Tabella 8 (Event process)', 37],
    [/\btype_event_environment\b/, 'Tabella 9 (Event environment)', 38]
  ];
  function guideRef(sec, file, msg) {
    const p = [], m = msg || '';
    if (sec === 'file') p.push('§4.1, Tabella 13, pag. 44', '§4.3, pag. 47');
    else if (sec === 'codifica') p.push('§4.1, Tabella 13 (ASCII UTF-8, fine riga LF), pag. 44');
    else if (sec === 'gocad') p.push('§3.1, pag. 6');
    else if (sec === 'descriptor') p.push('§4.1.1, pag. 45');
    else if (sec === 'id') p.push('§3.4, Tabella 12, pag. 43');
    else if (sec === 'geoit3d') { if (/ZIP/.test(m)) p.push('§4.1, pag. 44'); else if (/\.ts$/.test(file || '')) p.push('§3.1, pag. 6'); }
    if (['struttura', 'numeri', 'booleani', 'codici', 'id', 'carg'].includes(sec) && LG_CSV[file]) {
      // il campo citato per primo nel messaggio, se le linee guida lo descrivono
      const F = LG_FIELD[file] || {}; let best = null, at = Infinity;
      for (const k of Object.keys(F)) { const r = new RegExp(`(^|[^a-z_])${k}(?![a-z_])`).exec(m); if (r && (r.index < at || (r.index === at && k.length > best.length))) { best = k; at = r.index; } }
      p.push(best ? `${LG_CSV[file][0]}, ${file}, campo ${best}, pag. ${F[best]}` : `${LG_CSV[file][0]}, ${file}, pag. ${LG_CSV[file][1]}`);
    }
    if (['codici', 'carg', 'geoit3d'].includes(sec)) { const t = LG_TAB.find(x => x[0].test(m)); if (t) p.push(`${t[1]}, pag. ${t[2]}`); }
    return p.length ? p.join(' · ') : null;
  }

  function validate(input, D) {
    // input: array di {path, bytes}
    const R = { sections: [], files: {}, surfaces: [], tables: {}, stats: { err: 0, warn: 0, ok: 0 }, fixes: [] };
    const sec = (id, title, desc) => { const s = { id, title, desc, items: [] }; R.sections.push(s); return s; };
    const add = (s, level, file, msg, extra) => { s.items.push(Object.assign({ level, file, msg }, extra || {})); R.stats[level]++; if (file) { const f = R.files[file] || (R.files[file] = {}); f[s.id] = f[s.id] === 'err' || level === 'err' ? 'err' : (f[s.id] === 'warn' || level === 'warn' ? 'warn' : 'ok'); } };

    const byName = {}, extra = [];
    for (const f of input) { const b = base(f.path); if (!b || b.startsWith('.') || /__MACOSX/.test(f.path)) continue; if (byName[b]) extra.push({ name: b, dup: true }); else byName[b] = f; }

    /* 1. file */
    const s1 = sec('file', 'File obbligatori', 'Gli 11 file richiesti, con i nomi esatti, nella stessa cartella.');
    const others = Object.keys(byName).filter(n => !REQUIRED.includes(n) && !OPTIONAL[n]);
    for (const r of REQUIRED) {
      if (byName[r]) { add(s1, 'ok', r, 'Presente'); continue; }
      const sim = others.filter(o => o.toLowerCase() === r.toLowerCase() || lev(o, r) <= 3).slice(0, 3);
      add(s1, 'err', r, 'File mancante' + (sim.length ? `. Forse è ${list(sim)}? Rinominalo esattamente "${r}".` : ''), { fix: sim.length === 1 ? { rename: [sim[0], r] } : null });
    }
    others.forEach(o => add(s1, 'warn', null, `File non previsto: '${o}'. Non serve al visualizzatore: puoi toglierlo dal pacchetto.`));
    Object.keys(OPTIONAL).filter(n => byName[n]).forEach(n => add(s1, 'ok', n, 'File facoltativo riconosciuto: punti di misura dei parametri delle unità (linee guida §3.3).'));
    extra.filter(e => e.dup).forEach(e => add(s1, 'warn', e.name, `Ci sono due file chiamati '${e.name}' in cartelle diverse: viene usato il primo.`));

    const txt = {};
    for (const n of REQUIRED.concat(Object.keys(OPTIONAL))) if (byName[n]) txt[n] = decode(byName[n].bytes);

    /* 2. codifica */
    const s2 = sec('codifica', 'Codifica e fine riga', 'File in UTF-8 con terminazioni di riga LF (stile Unix).');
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
          add(s7, 'err', n, `Colonna '${c}': ${b.length} valori non validi (righe ${rowsTxt(b.map(o => o._line))}; valori ${list(u)}).` + (sug ? ' ' + sug + '.' : ''), { codes: c, bad: u, fix: u.every(v => m[v]) ? { replace: [n, c, m], guess: true } : null });
        }
      }
      if (!e) add(s7, 'ok', n, 'Tutti i codici sono nelle codelist');
    }
    // extra: code_model coerente
    const cms = new Set(); Object.values(T).forEach(t => t.rows.forEach(o => { if (!isNA(o.code_model)) cms.add(o.code_model.trim()); }));

    /* 8. GOCAD */
    const s8 = sec('gocad', 'Geometrie GOCAD', 'Come sono scritti i file .ts: righe ammesse, vertici e triangoli completi, nomi uguali agli ID dei CSV.');
    const bbox = {};
    for (const n of ['dem.ts', 'faults.ts', 'horizons.ts', 'units.ts']) {
      if (!txt[n]) continue;
      const text = txt[n].text, objs = parseTS(text); let e = 0;
      if (!objs.length) { add(s8, 'err', n, "Non trovo nessuna geometria: nessun oggetto ha la riga 'name:'.", { how: `Ogni geometria comincia con la riga 'GOCAD TSurf 1' e ha nell'intestazione il suo nome${GOCAD[n] ? `, per esempio 'name:${GOCAD[n].pfx}_0001_001'` : ", nella riga 'name:'"}. Se il file è vuoto o binario, esporta di nuovo in formato GOCAD TSurf di testo.` }); continue; }
      for (const k of checkKeywords(text).slice(0, 20)) { e++; add(s8, 'err', n, `Riga ${k.line}: ${k.msg}.`, Object.assign({ how: keywordHelp(k.w, k.line) }, /^P?ATOM$/.test(k.w) ? { fix: { tsatom: n } } : {})); }
      let nv = 0, nt = 0; const bb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (const o of objs) {
        nv += o.ids.length; nt += o.tri.length;
        if (o.bad.length) { e++; add(s8, 'err', n, `${o.name}: ${o.bad.length === 1 ? 'una riga di vertici o triangoli non si legge (riga' : `${o.bad.length} righe di vertici o triangoli non si leggono (righe`} ${rowsTxt(o.bad)}).`, { how: "Un vertice si scrive 'VRTX numero X Y Z', un triangolo 'TRGL a b c'. In quelle righe cerca un numero mancante, una lettera o la virgola al posto del punto decimale." }); }
        if (!o.ids.length) { e++; add(s8, 'err', n, `${o.name}: l'oggetto è vuoto, non ha vertici.`, { how: 'Esporta di nuovo questa superficie. Se non serve, toglila dal file e togli la sua riga dal CSV.' }); continue; }
        if (!o.tri.length && !o.tet.length) { e++; add(s8, 'err', n, `${o.name}: ci sono i vertici ma nessun triangolo, quindi non è una superficie.`, { how: 'Di solito è stata esportata una nuvola di punti o una linea: esporta la superficie triangolata (TSurf).' }); }
        const ids = new Map(o.ids.map((id, k) => [id, k]));
        const miss = o.tri.filter(t => !t.every(v => ids.has(v))), degen = o.tri.filter(t => t[0] === t[1] || t[0] === t[2] || t[1] === t[2]);
        const tmiss = o.tet.filter(t => !t.every(v => ids.has(v))), tdeg = o.tet.filter(t => new Set(t).size < 4);
        if (miss.length) { e++; add(s8, 'err', n, `${o.name}: ${miss.length === 1 ? 'un triangolo richiama' : `${miss.length} triangoli richiamano`} vertici che non esistono (es. ${miss.slice(0, 3).map(t => 'TRGL ' + t.join(' ')).join(', ')}).`, { how: 'I tre numeri dopo TRGL devono essere numeri di vertici (VRTX) dello stesso oggetto. Di solito il file è stato tagliato o unito a mano: esporta di nuovo la superficie.' }); }
        if (degen.length) { e++; add(s8, 'err', n, `${o.name}: ${degen.length === 1 ? 'un triangolo usa' : `${degen.length} triangoli usano`} due volte lo stesso vertice, quindi ${degen.length === 1 ? 'ha' : 'hanno'} area nulla (es. ${degen.slice(0, 3).map(t => 'TRGL ' + t.join(' ')).join(', ')}).`, { how: 'Cancella quelle righe TRGL: non disegnano niente, quindi la superficie non cambia. In alternativa usa la pulizia della mesh del software di modellazione.' }); }
        if (tmiss.length) { e++; add(s8, 'err', n, `${o.name}: ${tmiss.length} tetraedri richiamano vertici che non esistono.`, { how: 'I quattro numeri dopo TETRA devono essere numeri di vertici (VRTX) dello stesso oggetto: esporta di nuovo il volume.' }); }
        if (tdeg.length) { e++; add(s8, 'err', n, `${o.name}: ${tdeg.length} tetraedri usano due volte lo stesso vertice, quindi hanno volume nullo.`, { how: 'Cancella quelle righe TETRA o usa la pulizia della mesh del software di modellazione.' }); }
        const zs = new Set(); for (let k = 2; k < o.xyz.length && zs.size < 4; k += 3) zs.add(o.xyz[k]);
        if (zs.size < 4) add(s8, 'warn', n, `${o.name}: i vertici hanno meno di 4 quote diverse, la superficie sembra piatta.`, { how: 'Se è davvero orizzontale non fare niente. Altrimenti controlla che le quote (Z) siano state esportate.' });
        for (let k = 0; k < o.xyz.length; k += 3) { for (let a = 0; a < 3; a++) { const v = o.xyz[k + a]; if (v < bb[a]) bb[a] = v; if (v > bb[a + 3]) bb[a + 3] = v; } }
        const idx = []; for (const t of o.tri) if (t.every(v => ids.has(v)) && !(t[0] === t[1] || t[0] === t[2] || t[1] === t[2])) idx.push(ids.get(t[0]), ids.get(t[1]), ids.get(t[2]));
        R.surfaces.push({ file: n, name: o.name, xyz: o.xyz, idx });
      }
      bbox[n] = bb;
      const sp = GOCAD[n];
      if (sp) {
        const re = new RegExp('^' + sp.pfx + '_\\d{4}_\\d{3}$'), names = objs.map(o => o.name);
        const badN = names.filter(x => !re.test(x)); if (badN.length) { e++; add(s8, 'err', n, `${badN.length === 1 ? 'Una geometria ha un nome che non segue' : `${badN.length} geometrie hanno un nome che non segue`} lo schema ${sp.pfx}_XXXX_XXX: ${list(badN)}.`, { how: `Il nome è nella riga 'name:' e deve essere uguale all'id del CSV: ${sp.pfx}, quattro cifre, tre cifre, per esempio 'name:${sp.pfx}_0001_001'. Cambialo nel software di modellazione o con un editor di testo.` }); }
        const seen = new Set(), dup = new Set(); names.forEach(x => seen.has(x) ? dup.add(x) : seen.add(x));
        if (dup.size) { e++; add(s8, 'err', n, `Più geometrie hanno lo stesso nome: ${list([...dup])}.`, { how: 'Ogni geometria deve avere un ID diverso. Se sono pezzi della stessa superficie uniscili in un solo oggetto; se sono superfici diverse dai a ciascuna il suo ID, anche nel CSV.' }); }
        const csvIds = T[sp.csv] ? new Set(T[sp.csv].rows.map(o => String(o[T[sp.csv].H[0]]))) : null;
        if (csvIds) {
          const good = new Set(names.filter(x => re.test(x)));
          const onlyG = [...good].filter(x => !csvIds.has(x)).sort(), onlyC = [...csvIds].filter(x => !good.has(x)).sort();
          if (onlyG.length) { e++; add(s8, 'err', n, `${onlyG.length === 1 ? 'Una geometria non ha la sua riga' : `${onlyG.length} geometrie non hanno la loro riga`} in ${sp.csv}: ${list(onlyG, 3)}.`, { how: `Aggiungi a ${sp.csv} una riga con questo id e i suoi attributi. Se la riga c'è ma l'id è scritto in modo diverso, correggilo; se la geometria non serve, toglila da ${n}.`, ids: onlyG }); }
          if (onlyC.length) add(s8, 'warn', n, `${onlyC.length === 1 ? `Una riga di ${sp.csv} non ha` : `${onlyC.length} righe di ${sp.csv} non hanno`} la geometria in ${n}: ${list(onlyC, 3)}.`, { how: `Esporta in ${n} anche queste geometrie, con il nome uguale all'id. Se ci sono già ma con un nome diverso, correggi il nome. Se non fanno parte del modello, togli le righe dal CSV.` });
        }
      }
      if (!e) add(s8, 'ok', n, `${objs.length} oggetti, ${nv.toLocaleString('it-IT')} vertici, ${nt.toLocaleString('it-IT')} triangoli`);
    }
    // extra: estensioni coerenti
    if (bbox['dem.ts']) {
      const d = bbox['dem.ts'], w = Math.max(d[3] - d[0], d[4] - d[1]);
      for (const n of ['faults.ts', 'horizons.ts', 'units.ts']) { const b = bbox[n]; if (!b) continue;
        if (b[0] > d[3] + w || b[3] < d[0] - w || b[1] > d[4] + w || b[4] < d[1] - w) add(s8, 'warn', n, `Le geometrie sono lontane dal DEM in pianta: probabilmente i due file hanno sistemi di riferimento diversi.`, { extra: true, how: 'Esporta dem.ts e questo file nello stesso sistema di riferimento, EPSG 6708 (RDN2008 / UTM 33N).' });
        else if (b[5] > d[5] + (d[5] - d[2]) * 0.05 + 1) add(s8, 'warn', n, `Alcune geometrie arrivano ${Math.round(b[5] - d[5])} m più in alto del punto più alto del DEM.`, { extra: true, how: 'Taglia le superfici con la topografia nel software di modellazione.' }); }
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
        // linee guida §5: name è il nome sintetico del modello, al massimo 15 caratteri
        if (typeof j.name === 'string' && j.name.trim().length > 15) add(s9, 'warn', 'descriptor.json', `Il name '${j.name}' ha ${j.name.trim().length} caratteri: le linee guida chiedono un nome sintetico di al massimo 15 caratteri. La descrizione completa va in description.`, { extra: true });
        if (!e) add(s9, 'ok', 'descriptor.json', 'Struttura corretta');
        R.descriptor = j;
      }
    }
    if (cms.size > 1) add(s3, 'warn', null, `Nei CSV ci sono più valori di code_model: ${list([...cms])}. Di solito il pacchetto descrive un solo modello.`, { extra: true });

    /* 10. colori ed età secondo le linee guida (tutta verifica aggiuntiva) */
    const s10 = sec('carg', 'Colori, trasparenza ed età', 'Verifica aggiuntiva dalle linee guida ISPRA: colore delle faglie per tipo (Tabella 5), colore di superfici e unità per età o tipo di roccia (Tabella 2), valori di color_tone, ordine delle età.');
    const C = D.carg, X = { extra: true };
    if (C) {
      const A = C.ages, ageOf = v => isNA(v) ? null : A[String(v).trim().toUpperCase()] || null;
      const nm = c => D.labels[c] ? D.labels[c][0] : c;
      const colOf = v => intLike(v || '') ? Number(v) : null;
      const rock = n => C.igneous.includes(n) ? 'igneous' : C.metamorphic.includes(n) ? 'metamorphic' : null;
      const ids = rows => rows.map(o => o.id).filter(Boolean);
      const ex = (arr, f, k = 4) => arr.slice(0, k).map(f).join('; ') + (arr.length > k ? `; e altre ${arr.length - k}` : '');
      // faglie: colore dal tipo (Tabella 5)
      const nf = 'main_fault_attributes.csv', tf = T[nf];
      if (tf && tf.H.includes('type_fault') && tf.H.includes('color_fault')) {
        const bad = tf.rows.map(o => ({ o, want: C.fault[String(o.type_fault || '').trim().toUpperCase()], got: colOf(o.color_fault) })).filter(x => x.want && x.got !== x.want);
        if (bad.length) add(s10, 'warn', nf, `color_fault non coerente con type_fault in ${bad.length} ${bad.length === 1 ? 'faglia' : 'faglie'}: ${ex(bad, x => `${x.o.id} è ${x.o.type_fault}, colore atteso ${x.want} (${C.kinematics[x.want]}), trovato ${isNA(x.o.color_fault) ? 'vuoto' : x.o.color_fault}`)}. Tabella 5 delle linee guida.`, { extra: true, kind: 'color', ids: ids(bad.map(x => x.o)), fix: { cells: [nf, 'color_fault', bad.map(x => [x.o._line, String(x.want)])] } });
        else if (tf.rows.length) add(s10, 'ok', nf, 'Colori delle faglie coerenti con il tipo (Tabella 5)', X);
      }
      // superfici e unità: colore per età o per tipo di roccia, color_tone per rango, ordine delle età
      const tone = (n, ranks) => { const s = new Set(); ranks.forEach(r => (C.tones[r] || []).forEach(t => s.add(t))); return [...s].sort((a, b) => b - a); };
      const spec = [
        ['main_horizon_attributes.csv', 'color_surface', 'age_min_surface', 'age_max_surface', null, 'superficie', 'superfici'],
        ['main_unit_attributes.csv', 'color_unit', 'age_low', 'age_up', 'type_lithology_main', 'unità', 'unità']
      ];
      for (const [n, cc, older, younger, lith, one, many] of spec) {
        const t = T[n]; if (!t || !t.H.includes(cc)) continue;
        const wrongCol = [], wrongRock = [], wrongTone = [], inverted = [];
        for (const o of t.rows) {
          const a = ageOf(o[older]), b = ageOf(o[younger]), col = colOf(o[cc]);
          if (a && b && a.b < b.b && a.t < b.t) inverted.push(o);
          if (col === null) continue;
          const rk = rock(col);
          let ranks = [];
          if (rk) {
            ranks = ['rock'];
            // litologia dell'unità; per una superficie, quella delle unità sopra e sotto
            const U = T['main_unit_attributes.csv'], uRow = id => U && U.rows.find(r => r.id === id);
            const ls = (lith ? [o[lith]] : [o.id_ref_unit_up, o.id_ref_unit_down].map(uRow).filter(Boolean).map(r => r.type_lithology_main)).filter(v => !isNA(v)).map(v => String(v).trim().toUpperCase());
            if (ls.length && !ls.some(l => (rk === 'igneous' ? C.igneousLith : C.metamorphicLith).test(l))) wrongRock.push({ o, col, rk, l: ls.join(' / ') });
          } else if (a || b) {
            const s = [a, b].filter(Boolean), base = Math.max(...s.map(z => z.b)), top = Math.min(...s.map(z => z.t));
            const ok = Object.entries(A).filter(([, z]) => z.c && z.b > top && z.t < base);
            const hit = ok.filter(([, z]) => z.c === col);
            if (!hit.length) {
              // colore suggerito: quello del codice più preciso fra le due età
              const pick = [o[younger], o[older]].map(v => v && String(v).trim().toUpperCase()).find(v => A[v] && A[v].c);
              wrongCol.push({ o, col, sug: pick ? [A[pick].c, pick] : null });
              ranks = Object.values(A).filter(z => z.c === col).map(z => z.r);
            } else ranks = hit.map(([, z]) => z.r);
          }
          if (t.H.includes('color_tone') && ranks.length) {
            const rs = ranks.flatMap(r => r === 'OA' ? ['O', 'A'] : [r]), ok = tone(n, rs), v = o.color_tone;
            if (!isNA(v) && !(intLike(v) && ok.includes(Number(v)))) wrongTone.push({ o, ok, v });
          }
        }
        const lab = x => `${x.o.id} (${x.o[older] || '–'}–${x.o[younger] || '–'})`;
        if (wrongCol.length) add(s10, 'warn', n, `${cc} non corrisponde all'età in ${wrongCol.length} ${wrongCol.length === 1 ? one : many}: ${ex(wrongCol, x => `${lab(x)} ha ${x.col}${x.sug ? `, per ${nm(x.sug[1])} il colore è ${x.sug[0]}` : ''}`)}. Il colore va scelto in base all'età (Tabella 2) o fra quelli delle rocce plutoniche, vulcaniche (79–82) e metamorfiche (84, 86, 87, 90).`, { extra: true, kind: 'color', ids: ids(wrongCol.map(x => x.o)) });
        if (wrongRock.length) add(s10, 'warn', n, `Colore da roccia ${wrongRock[0].rk === 'igneous' ? 'plutonica o vulcanica' : 'metamorfica'} con una litologia di altro tipo in ${wrongRock.length} ${wrongRock.length === 1 ? one : many}: ${ex(wrongRock, x => `${x.o.id} ha ${x.col} e litologia ${x.l}${lith ? "" : " (unità sopra e sotto)"}`)}. I colori 79–82 sono per rocce ignee (RI, RV), 84–90 per rocce metamorfiche (RM).`, { extra: true, kind: 'color', ids: ids(wrongRock.map(x => x.o)) });
        if (wrongTone.length) add(s10, 'warn', n, `color_tone non ammesso in ${wrongTone.length} ${wrongTone.length === 1 ? one : many}: ${ex(wrongTone, x => `${x.o.id} ha ${x.v}, ammessi ${x.ok.join(', ')}`)}. Per un colore di periodo si usa solo 100, di epoca 100/70/50, di età-piano 100/70/50/30/10; per le rocce plutoniche, vulcaniche e metamorfiche solo 100.${wrongTone.some(x => String(x.v).trim() === '1') ? ' Il valore 1 non è previsto: se intendevi "opaco", è 100.' : ''}`, { extra: true, ids: ids(wrongTone.map(x => x.o)) });
        if (inverted.length) add(s10, 'warn', n, `Età invertite in ${inverted.length} ${inverted.length === 1 ? one : many}: ${ex(inverted, x => `${x.id}: ${older} ${x[older]} è più recente di ${younger} ${x[younger]}`)}. ${older} è l'età più antica, ${younger} la più recente.`, { extra: true, ids: ids(inverted) });
        if (!wrongCol.length && !wrongRock.length && !wrongTone.length && !inverted.length && t.rows.length) add(s10, 'ok', n, 'Colori, color_tone ed età coerenti con le linee guida', X);
      }
      const tones = 'main_fault_attributes.csv';
      if (T[tones] && T[tones].H.includes('color_tone')) { const b = T[tones].rows.filter(o => !isNA(o.color_tone) && !(intLike(o.color_tone) && [100, 70, 50, 30, 10, 0].includes(Number(o.color_tone)))); if (b.length) add(s10, 'warn', tones, `color_tone non ammesso in ${b.length} faglie (${list(b.map(o => o.id + ': ' + o.color_tone))}): i valori previsti sono 100, 70, 50, 30, 10 e 0.${b.some(o => String(o.color_tone).trim() === '1') ? ' Se intendevi "opaco", è 100.' : ''}`, { extra: true, ids: ids(b) }); }
    }

    /* 11. caricamento nel visualizzatore Geo-IT3D (verifica aggiuntiva, dal codice del visualizzatore) */
    const s11 = sec('geoit3d', 'Caricamento in Geo-IT3D', 'Verifica aggiuntiva ricavata dal codice del visualizzatore: struttura dello ZIP, intestazioni GOCAD, CSV e codici scritti esattamente come li cerca Geo-IT3D.');
    const BL = { extra: true, block: true };
    {
      // ZIP: Geo-IT3D estrae l'archivio e cerca i file nella radice
      const zipped = REQUIRED.map(n => byName[n]).filter(f => f && f.zip);
      const inDir = zipped.filter(f => /[\\/]/.test(f.path));
      if (inDir.length) { const dir = inDir[0].path.replace(/[\\/][^\\/]*$/, ''); add(s11, 'warn', null, `Nello ZIP i file stanno nella cartella '${dir}/': Geo-IT3D li cerca solo nella radice dello ZIP e il caricamento si ferma. Il pacchetto corretto li mette nella radice.`, Object.assign({ fix: { zipRoot: true } }, BL)); }
      else if (zipped.length) add(s11, 'ok', null, 'I file stanno nella radice dello ZIP', X);
      else add(s11, 'ok', null, "Caricato da una cartella: quando crei lo ZIP metti i file nella radice, non dentro una cartella (o scarica il pacchetto corretto, che è già fatto così).", X);
      // CSV: l'ID dev'essere la prima colonna, niente virgolette
      const csvs = Object.keys(CSV).concat(Object.keys(OPTIONAL)).filter(n => txt[n]);
      for (const n of csvs) {
        const text = txt[n].text.replace(/^\ufeff/, ''), first = (text.split('\n')[0] || '').split(',')[0].trim();
        if (first !== 'id') add(s11, 'warn', n, `La prima colonna è '${first}': Geo-IT3D usa la prima colonna come ID e non troverebbe gli attributi. Metti 'id' per prima.`, BL);
        if (text.includes('"')) {
          const p = parseCSV(text, ','), withSep = p.rows.some(r => r.some(v => /[,\n"]/.test(v)));
          add(s11, 'warn', n, withSep ? 'Ci sono campi fra virgolette che contengono virgole: Geo-IT3D legge i CSV senza interpretare le virgolette, quindi le colonne si spostano. Togli le virgole da quei testi.' : 'Ci sono valori fra virgolette: Geo-IT3D legge le virgolette come parte del valore, e i codici non vengono riconosciuti.', withSep ? BL : { extra: true, block: true, fix: { unquote: n } });
        }
      }
      // GOCAD: intestazione come la legge il parser del visualizzatore
      for (const n of ['dem.ts', 'faults.ts', 'horizons.ts', 'units.ts']) {
        if (!txt[n]) continue;
        const text = txt[n].text, lines = text.split('\n'), probs = [], parts = [], fixable = [];
        // il server apre il file in UTF-8 e riconosce un oggetto solo se la riga comincia con 'GOCAD TSurf'
        if (txt[n].bom) { probs.push("all'inizio del file c'è un carattere invisibile (BOM), che impedisce di riconoscere la riga 'GOCAD TSurf'"); fixable.push(1); }
        if (!txt[n].utf8) { probs.push('il file non è in UTF-8 (ci sono caratteri accentati in un\'altra codifica)'); fixable.push(1); }
        if (/\r/.test(text)) { probs.push('le righe finiscono alla maniera di Windows (CRLF): il nome dell\'oggetto verrebbe letto con un carattere in più'); fixable.push(1); }
        if (/^\s*GOCAD\s+TSolid/m.test(text)) probs.push('ci sono volumi TSolid (tetraedri): Geo-IT3D legge solo superfici TSurf, quindi esporta la superficie che racchiude il volume');
        const first = lines.map(l => l.trim()).find(s => s && !s.startsWith('#'));
        if (first && !/^GOCAD\s/.test(first)) probs.push(`la prima riga utile è '${first.slice(0, 30)}' invece di 'GOCAD TSurf 1'`);
        let obj = null, inH = false;
        const objs = [];
        lines.forEach((raw, k) => {
          const l = raw.replace(/\r$/, ''), s = l.trim();
          if (/^GOCAD\s/.test(s)) { obj = { line: k + 1, hdr: false, tface: 0, name: null, end: false, atom: 0 }; objs.push(obj); inH = false; return; }
          if (!obj) return;
          if (/^HEADER\s*\{/.test(s)) { obj.hdr = true; inH = true; if (s.replace(/^HEADER\s*\{/, '').trim()) { probs.push(`riga ${k + 1}: l'intestazione deve andare a capo dopo 'HEADER {'`); } return; }
          // anche i blocchi PROPERTY_CLASS_HEADER passano dallo stesso lettore dell'intestazione
          if (/^PROPERTY_CLASS_HEADER\b.*\{/.test(s)) { inH = !s.includes('}'); return; }
          if (inH) {
            // il parser di Geo-IT3D smette di leggere alla riga che contiene '}': se c'è anche il nome, il nome si perde
            if (s.includes('}')) { inH = false; if (/name\s*:/.test(s)) { probs.push(`riga ${k + 1}: il nome e la '}' sono sulla stessa riga, il nome non verrebbe letto`); fixable.push(1); } return; }
            // ogni riga dell'intestazione viene divisa in chiave:valore, anche le righe vuote e i commenti
            if (s === '' || (s.startsWith('#') && !s.includes(':'))) { probs.push(`riga ${k + 1}: ${s ? 'commento' : 'riga vuota'} dentro l'intestazione`); fixable.push(1); return; }
            const nc = (l.match(/:/g) || []).length;
            if (nc !== 1) probs.push(`riga ${k + 1}: nell'intestazione ogni riga deve essere 'chiave:valore', con un solo ':' (ora è '${s.slice(0, 40)}')`);
            else if (/^\s*name\s*:/.test(l) && l !== 'name:' + l.split(':')[1].trim()) { probs.push(`riga ${k + 1}: '${s}' ha spazi intorno al nome, che Geo-IT3D legge come parte dell'ID`); fixable.push(1); }
            return;
          }
          if (/^TFACE\b/.test(s)) obj.tface++;
          else if (/^P?ATOM\b/.test(s)) obj.atom++;
          else if (/^END$/.test(s)) obj.end = true;
        });
        const noHdr = objs.filter(o => !o.hdr);
        if (noHdr.length) probs.push(`${noHdr.length} oggetti senza blocco 'HEADER { … }' (es. riga ${noHdr[0].line})`);
        // ATOM: il lettore di Geo-IT3D non le registra come vertici e si ferma sui triangoli che le usano
        const atoms = objs.reduce((a, o) => a + o.atom, 0);
        if (atoms) { probs.push(atoms === 1 ? "c'è una riga ATOM, che non sa interpretare" : `ci sono ${atoms} righe ATOM, che non sa interpretare`); fixable.push(1); }
        if (probs.length) add(s11, 'warn', n, probs.length === 1 ? `Geo-IT3D non riuscirebbe a leggere questo file: ${probs[0]}.` : `Geo-IT3D non riuscirebbe a leggere questo file, per ${probs.length} motivi:`, Object.assign(probs.length > 1 ? { more: probs.slice(0, 6).concat(probs.length > 6 ? [`e altri ${probs.length - 6}`] : []) } : {}, fixable.length === probs.length ? { fix: { tshdr: n, tsatom: atoms ? n : null } } : { how: "Correggi le righe indicate con un editor di testo, oppure esporta di nuovo il file. Un'intestazione corretta è: 'GOCAD TSurf 1', poi 'HEADER {', poi 'name:ID', poi '}', ognuno su una riga." }, BL));
        const noEnd = objs.filter(o => !o.end);
        if (noEnd.length) add(s11, 'warn', n, `${noEnd.length === 1 ? "Un oggetto non finisce con la riga 'END'" : `${noEnd.length} oggetti non finiscono con la riga 'END'`} (es. quello che inizia alla riga ${noEnd[0].line}): Geo-IT3D ${noEnd.length === 1 ? 'lo' : 'li'} scarterebbe senza avvisare.`, Object.assign({ how: "Dopo l'ultimo triangolo di ogni oggetto aggiungi una riga con scritto solo 'END'. Se mancano anche dei triangoli il file è stato tagliato: esportalo di nuovo." }, BL));
        const multi = objs.filter(o => o.tface > 1);
        if (multi.length) parts.push(`${multi.length === 1 ? 'un oggetto è diviso' : `${multi.length} oggetti sono divisi`} in più parti (blocchi TFACE): la vista 3D le mostra tutte, ma l'impronta sulla mappa, le quote minime e massime e le interrogazioni usano solo la prima`);
        if (n === 'dem.ts' && objs.length > 1) parts.push(`ci sono ${objs.length} oggetti: Geo-IT3D usa solo il primo come topografia`);
        if (parts.length) add(s11, 'warn', n, parts.join('; ') + '.', X);
        if (!probs.length && !parts.length && !noEnd.length) add(s11, 'ok', n, 'Intestazioni GOCAD leggibili da Geo-IT3D', X);
      }
      // geometrie: Geo-IT3D lavora in EPSG 6708 dentro un'area fissa, e per ogni oggetto calcola l'impronta in pianta (un poligono)
      const EXT = [-331278.39, 3846440.97, 865258.04, 5256332.65];
      for (const n of ['dem.ts', 'faults.ts', 'horizons.ts', 'units.ts']) {
        const ss = R.surfaces.filter(s => s.file === n); if (!ss.length) continue;
        const out = [], deg = [], flat = [];
        for (const s of ss) {
          const p = s.xyz; let o = false, d = true;
          for (let k = 0; k < p.length; k += 3) { const x = p[k], y = p[k + 1]; if (x < EXT[0] || x > EXT[2] || y < EXT[1] || y > EXT[3]) o = true; if (Math.abs(x) > 180 || Math.abs(y) > 90) d = false; }
          if (o) (d ? deg : out).push(s.name);
          // impronta: se tutti i vertici stanno su una retta in pianta (es. faglia verticale piana) non è un poligono
          if (p.length >= 3) {
            let far = 0, fx = p[0], fy = p[1];
            for (let k = 3; k < p.length; k += 3) { const q = (p[k] - p[0]) ** 2 + (p[k + 1] - p[1]) ** 2; if (q > far) { far = q; fx = p[k]; fy = p[k + 1]; } }
            const L = Math.sqrt(far); let w = 0;
            if (L > 0) for (let k = 0; k < p.length; k += 3) { const c = Math.abs((fx - p[0]) * (p[k + 1] - p[1]) - (fy - p[1]) * (p[k] - p[0])) / L; if (c > w) w = c; }
            if (w < 1e-6) flat.push(s.name);
          }
        }
        if (deg.length) add(s11, 'warn', n, `${deg.length} oggetti hanno coordinate che sembrano gradi (es. ${list(deg, 3)}), mentre Geo-IT3D vuole metri.`, Object.assign({ how: 'Riproietta il modello in EPSG 6708 (RDN2008 / UTM 33N) ed esporta di nuovo il file.' }, BL));
        if (out.length) add(s11, 'warn', n, `${out.length} oggetti escono dall'area di EPSG 6708 gestita da Geo-IT3D (es. ${list(out, 3)}).`, Object.assign({ how: 'Controlla il sistema di riferimento: deve essere EPSG 6708 (RDN2008 / UTM 33N) anche se il foglio è in EPSG 6707 (UTM 32N).' }, BL));
        if (flat.length) add(s11, 'warn', n, `${flat.length} oggetti hanno tutti i vertici allineati in pianta (es. ${list(flat, 3)}), come una faglia verticale perfettamente piana: Geo-IT3D non riesce a calcolarne l'impronta e il caricamento si ferma.`, Object.assign({ how: 'Basta spostare in pianta un vertice di ogni oggetto, anche di pochi centimetri.' }, BL));
        if (!deg.length && !out.length && !flat.length) add(s11, 'ok', n, 'Coordinate dentro l\'area di EPSG 6708, impronte in pianta calcolabili', X);
      }
      // codici: Geo-IT3D li cerca scritti esattamente come nella codelist (maiuscole, spazi, zeri)
      for (const [n, cols] of Object.entries(CODES)) {
        const t = T[n]; if (!t) continue;
        for (const c of cols) {
          const dom = D.domains[c]; if (!dom || !t.H.includes(c)) continue;
          const isColor = c.startsWith('color_'), canon = new Map(dom.map(x => [isColor ? String(parseInt(x, 10)) : x.trim().toLowerCase(), isColor ? String(parseInt(x, 10)) : x.trim()]));
          const m = {};
          t.rows.forEach(o => { const v = o[c]; if (isNA(v)) return; const key = isColor ? (intLike(v) ? String(Number(v)) : null) : v.trim().toLowerCase(); const k = key && canon.get(key); if (k && k !== v) m[v] = k; });
          const u = Object.keys(m);
          // nel database di Geo-IT3D questi campi sono obbligatori: un codice non trovato ferma il caricamento
          const must = ['type_fault', 'color_fault', 'color_surface', 'type_unit'].includes(c);
          if (u.length) add(s11, 'warn', n, `Colonna '${c}': ${u.length} codici scritti in modo diverso dalla codelist (${u.slice(0, 4).map(v => `'${v}' → '${m[v]}'`).join(', ')}${u.length > 4 ? ' e altri' : ''}). Il notebook li accetta, ma Geo-IT3D cerca il codice esatto${must ? ': il campo è obbligatorio e il caricamento si fermerebbe' : ' e lascerebbe il campo vuoto'}.`, Object.assign({ fix: { replace: [n, c, m] } }, must ? BL : { extra: true }));
        }
      }
      // descriptor: Geo-IT3D mostra description.it e description.en
      const j = R.descriptor;
      if (j && j.description && typeof j.description === 'object' && !Array.isArray(j.description) && !('it' in j.description) && !('en' in j.description)) add(s11, 'warn', 'descriptor.json', `description non ha le chiavi 'it' o 'en': Geo-IT3D mostra solo quelle (es. {"it": "…", "en": "…"}).`, X);
      // file facoltativi dei parametri delle unità
      const na = 'main_unit_additional_attributes.csv', nc = 'main_unit_additional_attributes_coordinates.csv';
      if (txt[na] || txt[nc]) {
        if (!txt[na] || !txt[nc]) add(s11, 'warn', txt[na] ? na : nc, `Manca ${txt[na] ? nc : na}: Geo-IT3D usa i punti di misura solo se ci sono entrambi i file.`, X);
        const rd = n => { if (!txt[n]) return null; const p = parseCSV(txt[n].text.replace(/^\ufeff/, ''), ','), H = (p.rows[0] || []).map(h => h.trim()); return { H, rows: p.rows.slice(1).filter(r => !(r.length === 1 && r[0] === '')).map((r, i) => { const o = { _line: p.lines[i + 1] }; H.forEach((h, k) => o[h] = r[k]); return o; }) }; };
        const ta = rd(na), tc = rd(nc);
        for (const [n, t] of [[na, ta], [nc, tc]]) { if (!t) continue; const miss = OPTIONAL[n].filter(c => !t.H.includes(c)); if (miss.length) add(s11, 'warn', n, `Colonne mancanti: ${miss.join(', ')}. Geo-IT3D si fermerebbe leggendo i punti.`, BL); }
        if (ta && tc && tc.H.includes('elm_number') && ta.H.includes('elm_number')) {
          const have = new Set(ta.rows.map(o => o.id + '|' + o.elm_number));
          const orphan = tc.rows.filter(o => !have.has(o.id + '|' + o.elm_number));
          if (orphan.length) add(s11, 'warn', nc, `${orphan.length} punti senza valori in ${na} (${list(orphan.map(o => o.id + ' n. ' + o.elm_number))}): Geo-IT3D si fermerebbe.`, Object.assign({ ids: [...new Set(orphan.map(o => o.id))] }, BL));
          const badXYZ = tc.rows.filter(o => ['elm_longitude', 'elm_latitude', 'elm_depth'].some(c => !num(o[c] || '')));
          if (badXYZ.length) add(s11, 'warn', nc, `${badXYZ.length} punti con coordinate non numeriche o vuote (righe ${rowsTxt(badXYZ.map(o => o._line))}): Geo-IT3D si fermerebbe.`, BL);
          const unk = [...new Set(tc.rows.concat(ta.rows).map(o => o.id).filter(v => unt && !unt.has(v)))];
          if (unk.length) add(s11, 'warn', na, `ID di unità che non esistono in main_unit_attributes.csv: ${list(unk)}. Quei punti non verrebbero mostrati.`, X);
          if (!orphan.length && !badXYZ.length) add(s11, 'ok', nc, `${tc.rows.length} punti di misura leggibili`, X);
        }
      }
    }

    // a ogni problema il punto delle linee guida "Struttura della Banca Dati nazionale dei modelli geologici 3D"
    for (const s of R.sections) for (const i of s.items) if (i.level !== 'ok') { const r = guideRef(s.id, i.file, i.msg); if (r) i.ref = r; }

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
        // celle singole (es. colore della faglia dal tipo): [file, colonna, [[riga, valore], …]]
        const cl = all.filter(i => i.fix.cells && i.fix.cells[0] === n);
        if (cl.length) { const p = parseCSV(t, ','), H = p.rows[0]; cl.forEach(i => { const k = H.indexOf(i.fix.cells[1]), at = new Map(i.fix.cells[2]); let c = 0; p.rows.forEach((r, j) => { if (j && k >= 0 && at.has(p.lines[j]) && r.length > k) { r[k] = at.get(p.lines[j]); c++; } }); if (c) ch.push(`${i.fix.cells[1]} corretto in ${c} ${c === 1 ? 'riga' : 'righe'}`); }); t = p.rows.map(r => r.map(v => /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v).join(',')).join('\n') + '\n'; }
        // virgolette inutili: Geo-IT3D le leggerebbe come parte del valore
        if (all.some(i => i.fix.unquote === n) && t.includes('"')) { const p = parseCSV(t, ','); if (!p.rows.some(r => r.some(v => /[,\n"]/.test(v)))) { t = p.rows.map(r => r.join(',')).join('\n') + '\n'; ch.push('tolte le virgolette'); } }
      }
      // intestazioni GOCAD come le legge Geo-IT3D: 'name:ID' senza spazi, '}' su una riga a sé
      if (n.endsWith('.ts') && all.some(i => i.fix.tshdr === n)) {
        let inH = false, c = 0;
        t = t.split('\n').map(l => {
          const s = l.trim();
          if (/^HEADER\s*\{\s*$/.test(s) || (/^PROPERTY_CLASS_HEADER\b.*\{/.test(s) && !s.includes('}'))) { inH = true; return l; }
          if (!inH) return l;
          if (s.includes('}')) { inH = false; if (/name\s*:/.test(s)) { c++; const kv = s.replace(/\}\s*$/, '').trim(); return kv.replace(/^name\s*:\s*/, 'name:') + '\n}'; } return l; }
          // righe vuote e commenti senza ':' dentro l'intestazione: il lettore di Geo-IT3D si fermerebbe
          if (s === '' || (s.startsWith('#') && !s.includes(':'))) { c++; return null; }
          if (/^name\s*:/.test(s)) { const v = 'name:' + s.replace(/^name\s*:\s*/, ''); if (v !== l) c++; return v; }
          return l;
        }).filter(l => l !== null).join('\n');
        if (c) ch.push(`intestazioni GOCAD sistemate (${c})`);
      }
      // ATOM id rif → VRTX id x y z con le coordinate del vertice rif (stessa geometria, leggibile da Geo-IT3D)
      if (n.endsWith('.ts') && all.some(i => i.fix.tsatom === n)) {
        let xyz = new Map(), c = 0;
        t = t.split('\n').map(l => {
          const s = l.trim(), p = s.split(/\s+/);
          if (/^GOCAD\s/.test(s)) xyz = new Map();
          else if (/^P?VRTX\b/.test(s) && p.length >= 5) xyz.set(p[1], p.slice(2, 5).join(' '));
          else if (/^P?ATOM\b/.test(s) && xyz.has(p[2])) { xyz.set(p[1], xyz.get(p[2])); c++; return `VRTX ${p[1]} ${xyz.get(p[2])}`; }
          return l;
        }).join('\n');
        if (c) ch.push(`${c} righe ATOM trasformate in VRTX`);
      }
      if (n === 'descriptor.json') { const js = all.filter(i => i.fix.json); if (js.length) { try { const j = JSON.parse(t.replace(/^\ufeff/, '')); js.forEach(i => { j[i.fix.json[0]] = i.fix.json[1]; ch.push(`${i.fix.json[0]} = ${JSON.stringify(i.fix.json[1])}`); }); t = JSON.stringify(j, null, 2) + '\n'; } catch (e) { } } }
      if (ch.length) { out[n] = enc.encode(t); log.push(`${n}: ${ch.join(', ')}.`); }
    }
    if (all.some(i => i.fix.zipRoot)) log.push('File spostati nella radice dello ZIP, dove li cerca Geo-IT3D.');
    return { files: out, log };
  }

  function report(R, meta) {
    const L = [], ico = { ok: '✅', warn: '⚠️', err: '❌' };
    L.push('GEO-IT3D MODEL CHECK - VERIFICA DEL PACCHETTO','='.repeat(60), `Pacchetto: ${meta.name}`, `Data: ${meta.date}`, `Esito: ${R.verdict === 'ok' ? 'PRONTO' : R.verdict === 'warn' ? 'PRONTO CON AVVISI' : 'DA CORREGGERE'}`, `Errori: ${R.stats.err}   Avvisi: ${R.stats.warn}   Verifiche superate: ${R.stats.ok}`, '');
    for (const s of R.sections) { L.push('-'.repeat(60), s.title.toUpperCase(), '-'.repeat(60)); for (const i of s.items) L.push(`${ico[i.level]} ${i.file ? i.file + ': ' : ''}${i.msg}${i.extra ? ' [verifica aggiuntiva]' : ''}${i.block ? ' [blocca il caricamento in Geo-IT3D]' : ''}${i.more ? i.more.map(m => `\n     - ${m}`).join('') : ''}${i.how && !i.fix ? `\n     Come si corregge: ${i.how}` : ''}${i.ref ? `\n     Linee guida: ${i.ref}` : ''}`); L.push(''); }
    L.push('Le voci [verifica aggiuntiva] sono controlli che il validatore ufficiale check-GeoIT3D-model non fa: non cambiano l\'esito,',
      'ma segnalano problemi (colori, caricamento in Geo-IT3D) che altrimenti emergerebbero solo dopo la consegna.', '',
      'I riferimenti "Linee guida" rimandano a: Petricca P., D\'Ambrogi C., Congi M.P., Linee guida. Struttura della Banca Dati',
      'nazionale dei modelli geologici 3D, ISPRA. https://doi.org/10.15161/oar.it/vyn6s-4ra91');
    return L.join('\n');
  }

  function templates() {
    const o = {}; for (const [n, s] of Object.entries(CSV)) o[n] = s.cols.join(',') + '\n';
    o['descriptor.json'] = JSON.stringify({ code: 'XXXX', name: '', description: {}, author: '', source: '', doi: '', license: '', 'creation datetime': '2025-01-01T00:00:00', 'publication datetime': '2025-01-01T00:00:00', meta_url: null }, null, 2) + '\n';
    return o;
  }

  const API = { validate, fix, report, templates, parseTS, parseCSV, decode, base, lev, REQUIRED, OPTIONAL, CSV, CODES, BOOL, IDS, DESCRIPTOR };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.GeoCheck = API;
})(typeof self !== 'undefined' ? self : this);
