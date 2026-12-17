/* Motore di verifica dei pacchetti Geo-IT3D.
   Riproduce le verifiche di check-GeoIT3D-model (https://github.com/BaterHub/check-GeoIT3D-model)
   e aggiunge controlli extra segnalati come tali. Funziona nel browser e in Node. */
(function (root) {
  'use strict';

  const REQUIRED = ['dem.ts', 'faults.ts', 'horizons.ts', 'units.ts', 'descriptor.json',
    'main_fault_attributes.csv', 'main_fault_derived_attributes.csv', 'main_fault_kinematics_attributes.csv',
    'main_horizon_attributes.csv', 'main_horizon_derived_attributes.csv', 'main_unit_attributes.csv'];

  // geometrie che un modello può non avere (Geo-IT3D le accetta assenti, il notebook no). Se il .ts c'è, servono anche le sue tabelle
  const MAYBE = {
    'faults.ts': { csv: ['main_fault_attributes.csv', 'main_fault_derived_attributes.csv', 'main_fault_kinematics_attributes.csv'], what: 'faglie' },
    'horizons.ts': { csv: ['main_horizon_attributes.csv', 'main_horizon_derived_attributes.csv'], what: 'superfici' }
  };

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
  const DESCRIPTOR = { code: 'str', name: 'str', description: 'dict', author: 'str', source: 'str', doi: 'str', license: 'str', creation_datetime: 'date', publication_datetime: 'date', meta_url: 'null' };
  // il notebook scrive queste due chiavi con lo spazio; linee guida (§4.1.1) e Geo-IT3D usano il trattino basso. Si accettano entrambe
  const ALT = { creation_datetime: 'creation datetime', publication_datetime: 'publication datetime' };
  const NA = new Set(['', '#N/A', '#N/A N/A', '#NA', '-1.#IND', '-1.#QNAN', '-NaN', '-nan', '1.#IND', '1.#QNAN', '<NA>', 'N/A', 'NA', 'NULL', 'NaN', 'None', 'n/a', 'nan', 'null']);
  const SYN = { deg: ['degree', 'degrees', '°', 'gradi', 'grado', 'grad', 'deg.', 'dec', 'deg '], mm: ['millimetri', 'millimetro', 'millimeter', 'millimeters', 'millimetre', 'millimetres', 'mm.'] };
  const isNA = v => v === undefined || NA.has(v);

  /* ---------- utilità ---------- */
  const base = p => p.split(/[\\/]/).pop();
  const lev = (a, b) => { a = a.toLowerCase(); b = b.toLowerCase(); const m = a.length, n = b.length; if (!m) return n; if (!n) return m; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; };
  const list = (arr, n = 5) => arr.slice(0, n).map(x => "'" + x + "'").join(', ') + (arr.length > n ? ' e altri ' + (arr.length - n) : '');
  const rowsTxt = (arr, n = 5) => arr.slice(0, n).join(', ') + (arr.length > n ? ' e altre ' + (arr.length - n) : '');

  // messaggi: un solo caso resta nella frase, più casi diventano un elenco (more)
  const OBJ_ID = /^(FLT|SRF|UNT)_\d{4}_\d{3}$/, idsOf = rows => [...new Set(rows.map(o => o.id).filter(v => OBJ_ID.test(v || '')))];
  const PL = (n, one, many) => n === 1 ? one : `${n} ${many}`;
  const detail = (txt, parts, extra) => parts.length === 1 ? [`${txt}: ${parts[0]}.`, extra || {}] : [`${txt}:`, Object.assign({ more: parts.length > 7 ? parts.slice(0, 6).concat(`e altri ${parts.length - 6}`) : parts }, extra || {})];
  // valori sbagliati di una colonna, raggruppati: "'45.5' alla riga 2 (FLT_0001_001)", "'degrees' alle righe 2, 3, 4"
  const values = (rows, c) => {
    const m = new Map(), cut = v => v.length > 60 ? v.slice(0, 57) + '…' : v;
    rows.forEach(o => { const v = isNA(o[c]) ? '' : String(o[c]); if (!m.has(v)) m.set(v, []); m.get(v).push(o); });
    return [...m].map(([v, r]) => `${v === '' ? 'cella vuota' : `'${cut(v)}'`} ${r.length === 1 ? `alla riga ${r[0]._line}${c !== 'id' && OBJ_ID.test(r[0].id || '') ? ` (${r[0].id})` : ''}` : `alle righe ${rowsTxt(r.map(o => o._line), 8)}`}`);
  };
  const column = (c, one, many, rows, extra) => detail(`Colonna '${c}': ${PL(rows.length, one, many)}`, values(rows, c), Object.assign({ ids: idsOf(rows) }, extra || {}));

  // intestazione di un CSV: nomi scritti male, colonne facoltative mancanti, colonne vuote senza nome, ordine.
  // Restituisce cosa si può sistemare da solo; ciò che richiede dati o una scelta resta da fare a mano.
  function headerPlan(n, rows) {
    const spec = CSV[n].cols, raw = rows[0] || [], names = raw.map(h => h.trim());
    const data = rows.slice(1).filter(r => !(r.length === 1 && r[0] === '')), rect = data.every(r => r.length === raw.length);
    const miss = spec.filter(c => !raw.includes(c)), ext = raw.map((h, k) => [h, k]).filter(([h]) => !spec.includes(h));
    const to = new Map(), used = new Set(), sure = new Set();
    for (const [h, k] of ext) { const c = miss.find(m => !used.has(m) && m.toLowerCase() === names[k].toLowerCase()); if (c) { to.set(k, c); used.add(c); sure.add(k); } }
    for (const [h, k] of ext) {
      if (to.has(k) || !names[k]) continue;
      const near = miss.filter(m => !used.has(m)).map(m => [m, lev(names[k].toLowerCase(), m)]).filter(x => x[1] <= Math.min(2, Math.floor(x[0].length / 4))).sort((a, b) => a[1] - b[1]);
      if (near.length && (near.length === 1 || near[0][1] < near[1][1])) { to.set(k, near[0][0]); used.add(near[0][0]); }
    }
    const drop = rect ? ext.filter(([, k]) => !names[k] && data.every(r => !r[k].trim())).map(x => x[1]) : [];
    const keep = ext.filter(([, k]) => !to.has(k) && !drop.includes(k)), left = miss.filter(c => !used.has(c));
    // si aggiungono vuote solo le colonne in cui una cella vuota è ammessa; con una colonna in più, potrebbe essere quella con un altro nome
    const need = c => /^(id|code_model$|name_(fault|surface|unit)$)/.test(c) || (BOOL[n] || []).includes(c) || ['type_fault', 'color_fault', 'color_surface', 'type_unit'].includes(c);
    const dup = raw.find((h, k) => spec.includes(h) && raw.indexOf(h) !== k);
    const blank = rect && !keep.length && !dup ? left.filter(c => !need(c)) : [], hand = left.filter(c => !blank.includes(c));
    const full = rect && !keep.length && !hand.length && !dup;
    return { raw, miss, ext: ext.map(([h, k]) => ({ h, to: to.get(k), drop: drop.includes(k) })), blank, hand, keep, dup, rect, full, guess: [...to.keys()].some(k => !sure.has(k)), data: { to: [...to], drop, blank, full }, has: c => used.has(c) || blank.includes(c) };
  }
  const uomOf = c => !/_uom$/.test(c) ? '' : /^(mean|rake|pitch)/.test(c) ? 'deg' : 'mm';
  function applyHeader(n, rows, d) {
    const did = [], H = rows[0].slice(), q = c => `'${c}'`;
    d.to.forEach(([k, c]) => { did.push(`${q(H[k].trim() === c ? H[k] : H[k].trim())} → ${q(c)}`); H[k] = c; });
    if (!d.full && !d.blank.length && !d.drop.length) return [[H].concat(rows.slice(1)), did];
    const idx = H.map((c, k) => k).filter(k => !d.drop.includes(k)), all = idx.map(k => [H[k], k]).concat(d.blank.map(c => [c, -1]));
    if (d.full) { const a = all.map(x => x[0]).join(); all.sort((x, y) => CSV[n].cols.indexOf(x[0]) - CSV[n].cols.indexOf(y[0])); if (!d.blank.length && a !== all.map(x => x[0]).join()) did.push('mette le colonne nell\'ordine delle linee guida, ognuna con i suoi dati (controlla che i valori corrispondano ai nomi)'); }
    if (d.drop.length) did.push(d.drop.length === 1 ? 'toglie una colonna vuota senza nome' : `toglie ${d.drop.length} colonne vuote senza nome`);
    if (d.blank.length) did.push(`${d.blank.length === 1 ? 'aggiunge la colonna' : 'aggiunge le colonne'} ${d.blank.map(q).join(', ')}${d.blank.every(uomOf) ? '' : ', da compilare se hai i dati'}`);
    return [[all.map(x => x[0])].concat(rows.slice(1).map(r => r.length === 1 && r[0] === '' ? r : all.map(([c, k]) => k < 0 ? uomOf(c) : r[k]))), did];
  }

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
  // una riga di un oggetto GOCAD (s senza spazi ai lati, n = numero di riga)
  function tsLine(cur, s, n) {
    if (s.startsWith('name:')) { if (cur.name === null) cur.name = s.split('name:')[1].trim(); }
    else if (s.startsWith('VRTX') || s.startsWith('PVRTX')) { const p = s.split(/\s+/); if (p.length >= 5) { const id = Number(p[1]), x = Number(p[2]), y = Number(p[3]), z = Number(p[4]); if (Number.isInteger(id) && [x, y, z].every(Number.isFinite)) { cur.ids.push(id); cur.xyz.push(x, y, z); } else cur.bad.push(n); } }
    // ATOM id rif: nuovo vertice che riusa le coordinate del vertice rif
    else if (/^P?ATOM\b/.test(s)) { const p = s.split(/\s+/), id = Number(p[1]), ref = Number(p[2]), k = cur.ids.indexOf(ref), v = cur.big ? cur.xyz.a : cur.xyz; if (Number.isInteger(id) && k >= 0) { cur.ids.push(id); cur.xyz.push(v[3 * k], v[3 * k + 1], v[3 * k + 2]); cur.atoms = (cur.atoms || 0) + 1; } else cur.bad.push(n); }
    else if (s.startsWith('TRGL')) { const p = s.split(/\s+/); if (p.length >= 4) { const t = [Number(p[1]), Number(p[2]), Number(p[3])]; if (t.every(Number.isInteger)) cur.big ? cur.tri.push(...t) : cur.tri.push(t); else cur.bad.push(n); } }
    else if (s.startsWith('TETRA')) { const p = s.split(/\s+/); if (p.length >= 5) { const t = [1, 2, 3, 4].map(k => Number(p[k])); if (t.every(Number.isInteger)) cur.tet.push(t); else cur.bad.push(n); } }
  }
  function parseTS(text) {
    const objs = []; let cur = null; const lines = text.split(/\r?\n/);
    const close = () => { if (cur && cur.name !== null) objs.push(cur); };
    for (let n = 0; n < lines.length; n++) {
      const s = lines[n].trim();
      if (s.startsWith('GOCAD ')) { close(); cur = { name: null, line: n + 1, ids: [], xyz: [], tri: [], tet: [], bad: [] }; }
      else if (!cur) continue;
      else tsLine(cur, s, n + 1);
    }
    close();
    return objs;
  }

  /* ---------- GOCAD grandi ----------
     Un DEM a 10 m su un foglio intero supera facilmente 500 MB e il browser non può contenere un testo così lungo
     (TextDecoder restituisce una stringa vuota). Sopra API.BIG byte i .ts si leggono direttamente dai byte: vertici e triangoli
     in vettori numerici, e di ogni serie di righe uguali (VRTX, TRGL) resta nel testo solo la prima, con il suo numero di riga. */
  const isBig = (n, b) => n.endsWith('.ts') && b.length > API.BIG;
  // risultati già calcolati per gli stessi byte: se si ricarica un altro file, quello grande non si rilegge
  const MEMO = new WeakMap(), memo = (b, k, f) => { let m = MEMO.get(b); if (!m) MEMO.set(b, m = {}); return k in m ? m[k] : (m[k] = f()); };
  class Grow {
    constructor(T, w) { this.a = new T(3072); this.n = 0; this.w = w; }
    get length() { return this.n / this.w; }
    push(...v) { if (this.n + v.length > this.a.length) this.more(); for (const x of v) this.a[this.n++] = x; }
    more() { const b = new this.a.constructor(this.a.length * 2); b.set(this.a); this.a = b; }
    indexOf(v) { const k = this.a.indexOf(v); return k < this.n ? k : -1; }
    done() { return this.a.subarray(0, this.n); }
  }
  // i byte sono UTF-8 valido? (a blocchi, senza tenere il testo)
  function utf8ok(b) {
    const d = new TextDecoder('utf-8', { fatal: true });
    try { for (let i = 0; i < b.length; i += 1 << 24) d.decode(b.subarray(i, i + (1 << 24)), { stream: true }); d.decode(); return true; } catch (e) { return false; }
  }
  const P10 = Array.from({ length: 23 }, (_, k) => Number('1e' + k));
  function readBig(bytes) {
    const bom = bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF, utf8 = utf8ok(bytes), b = bom && utf8 ? bytes.subarray(3) : bytes, N = b.length;
    const td = new TextDecoder(utf8 ? 'utf-8' : 'windows-1252', { ignoreBOM: true }), str = (i, j) => td.decode(b.subarray(i, j));
    const objs = [], keep = [], nums = []; let cur = null, run = '', line = 0, i = 0, p = 0, e = 0, cr = false;
    const close = () => { if (cur && cur.name !== null) { cur.ids = cur.ids.done(); cur.xyz = cur.xyz.done(); objs.push(cur); } };
    // numero a partire da p; NaN se la scrittura non è quella semplice (la riga passa allora al lettore normale)
    const num = () => {
      while (p < e && (b[p] === 32 || b[p] === 9)) p++;
      const s = p; let neg = false, m = 0, dg = 0, fr = -1;
      if (b[p] === 45) { neg = true; p++; }
      for (; p < e; p++) { const c = b[p]; if (c >= 48 && c <= 57) { m = m * 10 + c - 48; if (m) dg++; if (fr >= 0) fr++; } else if (c === 46 && fr < 0) fr = 0; else break; }
      if (p === s || (p < e && b[p] !== 32 && b[p] !== 9)) return NaN;
      if (dg > 15 || fr > 22) return Number(str(s, p));
      if (p - s - (neg ? 1 : 0) - (fr >= 0 ? 1 : 0) === 0) return NaN;
      const v = fr > 0 ? m / P10[fr] : m; return neg ? -v : v;
    };
    const small = v => Number.isInteger(v) && Math.abs(v) < 2147483648;
    while (i < N) {
      let j = b.indexOf(10, i); if (j < 0) j = N;
      line++; e = j; if (e > i && b[e - 1] === 13) { e--; cr = true; }
      p = i; while (p < e && (b[p] === 32 || b[p] === 9)) p++;
      while (e > p && (b[e - 1] === 32 || b[e - 1] === 9)) e--;
      let kind = '', ok = false; const c = b[p];
      if (c === 86 && b[p + 1] === 82 && b[p + 2] === 84 && b[p + 3] === 88 && b[p + 4] === 32) { kind = 'VRTX'; p += 5; }
      else if (c === 80 && b[p + 1] === 86 && b[p + 2] === 82 && b[p + 3] === 84 && b[p + 4] === 88 && b[p + 5] === 32) { kind = 'PVRTX'; p += 6; }
      else if (c === 84 && b[p + 1] === 82 && b[p + 2] === 71 && b[p + 3] === 76 && b[p + 4] === 32) { kind = 'TRGL'; p += 5; }
      if (kind) {
        if (!cur) ok = true;
        else if (kind === 'TRGL') { const x = num(), y = num(), z = num(); if (small(x) && small(y) && small(z)) { cur.tri.push(x, y, z); ok = true; } }
        else { const id = num(), x = num(), y = num(), z = num(); if (small(id) && Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) { cur.ids.push(id); cur.xyz.push(x, y, z); ok = true; } }
      }
      if (!ok || kind !== run) {
        const l = str(i, j), s = l.trim();
        if (kind !== run || !kind) { keep.push(l); nums.push(line); }
        if (!ok) {
          if (s.startsWith('GOCAD ')) { close(); cur = { big: true, name: null, line, ids: new Grow(Int32Array, 1), xyz: new Grow(Float64Array, 1), tri: new Grow(Int32Array, 3), tet: [], bad: [] }; }
          else if (cur) tsLine(cur, s, line);
        }
        run = kind;
      }
      i = j + 1;
    }
    close();
    return { text: keep.join('\n'), nums, objs, utf8, bom: bom && utf8, big: true, cr };
  }
  // controlli e indici dei triangoli di un oggetto letto con readBig: stessi risultati di quelli sugli oggetti normali
  function bigMesh(o) {
    if (o.mesh) return o.mesh;
    const t = o.tri.done(), n = t.length / 3; let max = -1, min = 0;
    for (const id of o.ids) { if (id > max) max = id; if (id < min) min = id; }
    let at;
    if (min >= 0 && max < 1e8) { const m = new Int32Array(max + 1).fill(-1); o.ids.forEach((id, k) => { m[id] = k; }); at = v => (v >= 0 && v <= max ? m[v] : -1); }
    else { const m = new Map(); o.ids.forEach((id, k) => m.set(id, k)); at = v => { const k = m.get(v); return k === undefined ? -1 : k; }; }
    const cnt = () => ({ length: 0, es: [], slice(a, z) { return this.es.slice(a, z); }, put(x) { if (this.length++ < 3) this.es.push(x); } });
    const miss = cnt(), degen = cnt(), idx = new Uint32Array(t.length); let k = 0;
    for (let q = 0; q < 3 * n; q += 3) {
      const a = t[q], b = t[q + 1], c = t[q + 2], A = at(a), B = at(b), C = at(c), no = A < 0 || B < 0 || C < 0, dg = a === b || a === c || b === c;
      if (no) miss.put([a, b, c]); if (dg) degen.put([a, b, c]);
      if (!no && !dg) { idx[k++] = A; idx[k++] = B; idx[k++] = C; }
    }
    o.tri = { length: n };
    return (o.mesh = { miss, degen, idx: idx.subarray(0, k) });
  }
  // passo di un DEM a griglia, dai primi vertici: la distanza mediana fra un vertice e il successivo
  function gridStep(bytes) {
    const v = []; for (const l of new TextDecoder().decode(bytes).split('\n')) { const p = l.trim().split(/\s+/); if (/^P?VRTX$/.test(p[0]) && p.length >= 5) v.push([Number(p[2]), Number(p[3])]); if (v.length > 5000) break; }
    const d = []; for (let i = 1; i < v.length; i++) { const q = Math.hypot(v[i][0] - v[i - 1][0], v[i][1] - v[i - 1][1]); if (q > 0) d.push(q); }
    d.sort((a, b) => a - b); return d.length > 20 ? Math.round(d[d.length >> 1] * 10) / 10 : 0;
  }
  // correzioni su un .ts grande: un blocco di righe alla volta, scritto in un unico vettore di byte
  function fixBig(bytes, hdr, atom, file) {
    const bom = bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF, utf8 = utf8ok(bytes), b = bom && utf8 ? bytes.subarray(3) : bytes, N = b.length, ch = [];
    const cr = b.indexOf(13) >= 0; let hi = 0, at = null, hf = null;
    if (!utf8) ch.push('converte in UTF-8'); if (bom && utf8) ch.push('toglie il BOM'); if (cr) ch.push('mette la fine riga LF');
    if (utf8 && !hdr && !atom) {
      if (!cr) return { bytes: b, ch };
      const out = new Uint8Array(N); let k = 0;
      for (let i = 0; i < N; i++) { const c = b[i]; if (c !== 13) out[k++] = c; else if (b[i + 1] !== 10) out[k++] = 10; }
      return { bytes: out.subarray(0, k), ch };
    }
    let nAtom = 0;
    if (atom) { const r = readBig(bytes), refs = new Set(), al = r.text.split('\n').map(l => l.trim()).filter(l => /^P?ATOM\b/.test(l)); al.forEach(l => refs.add(l.split(/\s+/)[2])); nAtom = al.length; at = atomFixer(refs); }
    if (hdr) hf = headerFixer(file);
    if (!utf8) for (let i = 0; i < N; i++) if (b[i] > 127) hi++;
    const out = new Uint8Array(N + 2 * hi + 120 * nAtom + 1024), enc = new TextEncoder(), td = new TextDecoder(utf8 ? 'utf-8' : 'windows-1252', { ignoreBOM: true }); let k = 0;
    for (let i = 0; i < N;) {
      let j = i + (1 << 24) >= N ? N : b.indexOf(10, i + (1 << 24)) + 1; if (!j) j = N;
      let L = td.decode(b.subarray(i, j)).replace(/\r\n?/g, '\n').split('\n'); const last = L.pop(); // dopo l'ultimo a capo resta '' (o la riga finale senza a capo)
      if (last !== '') L.push(last);
      if (hf) L = L.map(hf.line).filter(l => l !== null);
      if (at) L = L.map(at.line);
      const r = enc.encodeInto(L.join('\n') + (last === '' && L.length ? '\n' : ''), out.subarray(k)); k += r.written; i = j;
    }
    if (hf && hf.n()) ch.push(`sistema le intestazioni GOCAD (${hf.n()})`); if (at && at.n()) ch.push(`trasforma ${at.n()} righe ATOM in VRTX`);
    return { bytes: out.subarray(0, k), ch };
  }
  // righe dell'intestazione di un oggetto (fra 'GOCAD TSurf' e i vertici). Di HEADER { … } Geo-IT3D usa solo 'name', e le altre righe
  // descrittive non le legge: si possono togliere. Non si toccano i dati (parola seguita da numeri) né ciò che somiglia a una riga prevista
  const dataLike = s => /^\S+\s+[+-]?\d+\s+[+-]?[\d.]+/.test(s);
  const nearKW = s => { const w = s.split(/\s+/)[0].toUpperCase(); return KW.header.concat(KW.coord, KW.conn).some(k => k.toUpperCase() === w || (w.length > 4 && lev(k.toUpperCase(), w) <= 2)); };
  const extraHdr = s => !dataLike(s) && !nearKW(s) && !/^[{}]/.test(s);
  const HNAME = /^\*?name\s*[:=]\s*(.*)$/i, HKEEP = /^\*(visible|solid\*color):[^:]*$/;
  // riga che sta dopo il blocco HEADER: se la si incontra prima di '}', la parentesi manca
  const bodyLine = s => !/:/.test(s) && (dataLike(s) || /^(GOCAD|NAME|AXIS_|ZPOSITIVE|END|PROPERT|PROP_|NO_DATA|ESIZES|UNITS|TFACE|VRTX|PVRTX|TRGL|GEOLOGICAL|STRATIGRAPHIC)/.test(s));
  // intestazioni GOCAD come le legge Geo-IT3D: 'GOCAD TSurf 1', 'HEADER {', 'name:ID', '}', ognuno su una riga, senza righe che non servono
  function headerFixer(file) {
    const dem = file === 'dem.ts'; let st = '', buf = [], c = 0; // st: '' fuori, 'obj' fra GOCAD e i vertici, 'wait' dopo HEADER senza '{', 'in' dentro HEADER, 'skip' dentro PROPERTY_CLASS_HEADER
    let seen = false;
    const block = () => {
      const keep = []; let names = 0;
      for (const l of buf) {
        const s = l.trim(), m = HNAME.exec(s);
        if (m) { const v = m[1].trim().replace(/^(["'])(.*)\1$/, '$2').trim(); if (v) { keep.push('name:' + v); names++; } }
        else if (HKEEP.test(s)) keep.push(s);
      }
      if (!names && dem) keep.unshift('name:dem');
      return ['HEADER {', ...keep, '}'].join('\n');
    };
    let orig = [];
    const close = tail => { const b = block(); if (b !== orig.join('\n')) c++; buf = []; orig = []; st = 'obj'; seen = true; return tail === undefined ? b : b + '\n' + tail; };
    const line = l => {
      if (st === '' && /^[VPTAE]/.test(l)) return l; // vertici e triangoli: la quasi totalità delle righe
      const s = l.trim();
      if (st === 'skip') { if (s.includes('}')) st = 'obj'; return null; }
      if (st === 'wait') { orig.push(l); if (s === '') return null; st = 'in'; if (s[0] === '{') { const r = s.slice(1).trim(); if (!r) return null; return inside(r); } return inside(s, l); }
      if (st === 'in') { orig.push(l); return inside(s, l); }
      if (/^gocad\s/i.test(s)) {
        st = 'obj'; seen = false; const v = s.replace(/^gocad\s+tsurf\b/i, 'GOCAD TSurf');
        if (v !== s) c++; return v !== s ? v : l;
      }
      if (st !== 'obj') return l;
      const h = /^HEADER\s*(\{?)(.*)$/.exec(s);
      if (h && !seen) { orig.push(l); buf = []; if (!h[1] && !h[2].trim()) { st = 'wait'; return null; } st = 'in'; return h[2].trim() ? inside(h[2].trim()) : null; }
      if (/^(TFACE|P?VRTX|P?ATOM|TRGL|TETRA|END$)/.test(s)) { st = ''; if (dem && !seen) { c++; return 'HEADER {\nname:dem\n}\n' + l; } return l; }
      if (/^PROPERTY_CLASS_HEADER\b/.test(s)) { c++; if (s.includes('{') && !s.includes('}')) st = 'skip'; return null; }
      if (s && !/^(#|\/\/)/.test(s) && !KW.header.concat(KW.special).some(k => s.startsWith(k)) && !s.startsWith('END') && extraHdr(s)) { c++; return null; }
      return l;
    };
    const inside = (s, l) => {
      const k = s.indexOf('}');
      if (k >= 0) { if (s.slice(0, k).trim()) buf.push(s.slice(0, k)); const r = s.slice(k + 1).trim(); return close(r || undefined); }
      if (bodyLine(s)) { orig.pop(); orig.push(null); const b = close(), r = line(l === undefined ? s : l); return r === null ? b : b + '\n' + r; }
      buf.push(s); return null;
    };
    return { n: () => c, line };
  }
  // ATOM id rif → VRTX id x y z con le coordinate del vertice rif (stessa geometria, leggibile da Geo-IT3D); refs: i soli vertici da ricordare
  function atomFixer(refs) {
    let xyz = new Map(), c = 0; const put = (k, v) => { if (!refs || refs.has(k)) xyz.set(k, v); };
    return { n: () => c, line: l => {
      const s = l.trim(); if (refs && s.startsWith('TRGL')) return l;
      const p = s.split(/\s+/);
      if (/^GOCAD\s/.test(s)) xyz = new Map();
      else if (/^P?VRTX\b/.test(s) && p.length >= 5) put(p[1], p.slice(2, 5).join(' '));
      else if (/^P?ATOM\b/.test(s) && xyz.has(p[2])) { const v = xyz.get(p[2]); put(p[1], v); c++; return `VRTX ${p[1]} ${v}`; }
      return l;
    } };
  }

  function checkKeywords(text, nums) {
    const errs = [], seen = new Set(); let sec = null, blk = false, pre = false; // blk: dentro HEADER { … }; pre: prima dei vertici dell'oggetto
    const sw = (s, arr) => arr.some(k => s.startsWith(k));
    const lines = text.split(/\r?\n/);
    for (let n = 0; n < lines.length; n++) {
      const s = lines[n].trim();
      if (/^HEADER\b/.test(s)) blk = true; else if (blk && (s.includes('}') || bodyLine(s))) blk = false;
      if (!s || ['{', '}', '#', '//'].some(c => s.startsWith(c)) || ['END', 'PROPERTIES', 'ESIZES'].includes(s)) continue;
      if (sw(s, KW.special)) continue;
      if (s.startsWith('GOCAD')) sec = 'header'; else if (sw(s, KW.coord)) sec = 'coord'; else if (sw(s, KW.conn)) sec = 'conn'; else if (s.startsWith('END')) sec = null;
      if (sec) pre = sec === 'header';
      const w = s.split(/\s+/)[0];
      const allowed = sec === 'header' ? KW.header : sec === 'coord' ? KW.coord : sec === 'conn' ? KW.conn : null;
      const where = { header: "nell'intestazione dell'oggetto", coord: 'fra i vertici (VRTX)', conn: 'fra i triangoli (TRGL)' }[sec];
      if (allowed && !sw(s, allowed)) { const k = sec + w; if (!seen.has(k)) { seen.add(k); errs.push({ w, line: nums ? nums[n] : n + 1, hdr: pre && (blk || extraHdr(s)), msg: `la riga comincia con '${w}', che non è ammesso ${where}` }); } }
      if (!sw(s, KW.header.concat(KW.coord, KW.conn, KW.special)) && !sw(s, ['*', 'PROPERTY', 'SOLID']) && !seen.has('?' + w) && !(allowed && seen.has(sec + w))) { seen.add('?' + w); errs.push({ w, line: nums ? nums[n] : n + 1, hdr: pre && (blk || extraHdr(s)), msg: `la riga comincia con '${w}', che non fa parte del formato TSurf previsto` }); }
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
  function guideRef(sec, file, msg, how) {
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
    if (['codici', 'carg', 'geoit3d'].includes(sec)) { const t = LG_TAB.find(x => x[0].test(m)) || (sec === 'carg' && LG_TAB.find(x => x[0].test(how || ''))); if (t) p.push(`${t[1]}, pag. ${t[2]}`); }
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
    const s1 = sec('file', 'File del pacchetto', 'Servono sempre dem.ts, units.ts, main_unit_attributes.csv e descriptor.json. Se il modello ha delle faglie servono anche faults.ts e le sue tre tabelle main_fault_*.csv; se ha delle superfici, horizons.ts e le sue due tabelle main_horizon_*.csv. I nomi devono essere esattamente questi e i file vanno tutti nella stessa cartella.');
    const others = Object.keys(byName).filter(n => !REQUIRED.includes(n) && !OPTIONAL[n]);
    const renamed = {};
    const simTo = r => others.filter(o => o.toLowerCase() === r.toLowerCase() || lev(o, r) <= 3);
    // file che possono mancare: solo un avviso, perché potrebbero essere stati dimenticati
    R.absent = [];
    for (const [ts, g] of Object.entries(MAYBE)) {
      if (byName[ts] || simTo(ts).length) continue;
      const have = g.csv.filter(c => byName[c]), odd = others.filter(o => /\.ts$/i.test(o));
      R.absent.push(ts, ...g.csv.filter(c => !byName[c] && !simTo(c).length));
      add(s1, 'warn', ts, `Il file non c'è. ` + (have.length ? `Nel pacchetto però ${have.length === 1 ? `c'è la sua tabella ${have[0]}` : `ci sono le sue tabelle (${have.join(', ')})`}: è probabile che sia stato dimenticato.` : `È ammesso solo se il modello non ha ${g.what}: in quel caso non servono neanche le sue tabelle CSV.`) + (odd.length ? ` Fra i file caricati c'è ${list(odd)}, che non riconosco: potrebbe essere lui.` : ''),
        { extra: true, how: `Se il modello ha delle ${g.what}, aggiungi ${ts}${have.length === g.csv.length ? '' : ` e ${have.length ? 'le tabelle che mancano' : 'le sue tabelle'} (${g.csv.filter(c => !byName[c]).join(', ')})`}. Se non ne ha, ${have.length ? `togli anche ${have.join(', ')}` : 'non devi fare niente'}. Il notebook Python invece lo segnala ancora come file mancante.` });
    }
    R.need = REQUIRED.filter(r => !R.absent.includes(r));
    for (const r of R.need) {
      if (byName[r]) { add(s1, 'ok', r, 'Presente'); continue; }
      const sim = simTo(r).slice(0, 3), own = Object.keys(MAYBE).find(k => MAYBE[k].csv.includes(r) && byName[k]);
      add(s1, 'err', r, 'File mancante' + (sim.length ? `. Forse è ${list(sim)}? Rinominalo esattamente "${r}".` : own ? `: serve perché nel pacchetto c'è ${own}.` : ''), { fix: sim.length === 1 ? { rename: [sim[0], r] } : null });
      if (sim.length === 1 && !renamed[sim[0]]) renamed[sim[0]] = r;
    }
    others.forEach(o => renamed[o] ? add(s1, 'warn', null, `File non previsto: '${o}'. Sembra ${renamed[o]} con il nome sbagliato.`, { fix: { rename: [o, renamed[o]] } }) : add(s1, 'warn', null, `File non previsto: '${o}'. Non serve al visualizzatore: puoi toglierlo dal pacchetto.`));
    Object.keys(OPTIONAL).filter(n => byName[n]).forEach(n => add(s1, 'ok', n, 'File facoltativo riconosciuto: punti di misura dei parametri delle unità (linee guida §3.3).'));
    extra.filter(e => e.dup).forEach(e => add(s1, 'warn', e.name, `Ci sono due file chiamati '${e.name}' in cartelle diverse: viene usato il primo.`));

    const txt = {};
    for (const n of REQUIRED.concat(Object.keys(OPTIONAL))) if (byName[n] && !byName[n].skip) txt[n] = isBig(n, byName[n].bytes) ? memo(byName[n].bytes, 'read', () => readBig(byName[n].bytes)) : decode(byName[n].bytes);

    /* 2. codifica */
    const s2 = sec('codifica', 'Codifica e fine riga', 'File in UTF-8 con terminazioni di riga LF (stile Unix).');
    for (const n of REQUIRED.filter(n => n.endsWith('.csv') && txt[n])) {
      const t = txt[n], crlf = /\r\n/.test(t.text); let ok = true;
      if (!t.utf8) { ok = false; add(s2, 'err', n, 'Il file non è salvato in UTF-8: le lettere accentate verrebbero lette male.', { fix: { recode: n } }); }
      if (t.bom) { ok = false; add(s2, 'err', n, "All'inizio del file c'è un carattere invisibile (BOM), che Excel aggiunge salvando: il nome della prima colonna, 'id', non verrebbe riconosciuto.", { fix: { bom: n } }); }
      if (crlf) { ok = false; add(s2, 'err', n, 'Le righe finiscono alla maniera di Windows (CRLF), mentre le linee guida chiedono quella di Unix (LF).', { fix: { crlf: n } }); }
      if (ok) add(s2, 'ok', n, 'UTF-8, LF');
    }
    for (const n of REQUIRED.filter(n => !n.endsWith('.csv') && txt[n])) { const t = txt[n]; if (!t.utf8 || t.bom) add(s2, 'warn', n, t.utf8 ? "All'inizio del file c'è un carattere invisibile (BOM)." : 'Il file non è salvato in UTF-8.', { extra: true, how: 'Il notebook controlla solo i CSV, ma conviene salvare anche questo in UTF-8 senza BOM, con un editor di testo.' }); }

    /* 3. struttura CSV */
    const s3 = sec('struttura', 'Struttura dei CSV', 'Separatore virgola, colonne previste, stesso numero di campi in ogni riga, lunghezza massima di codici e nomi.');
    const T = {};
    for (const [n, spec] of Object.entries(CSV)) {
      if (!txt[n]) continue;
      const text = txt[n].text.replace(/^﻿/, ''), first = text.split('\n').slice(0, 3).join('\n');
      let sep = ',';
      if (!first.includes(',')) { if (first.includes(';')) { sep = ';'; add(s3, 'err', n, "Le colonne sono separate da punto e virgola invece che da virgola (succede salvando da Excel in italiano).", { fix: { sep: [n, ';'] } }); } else if (first.includes('\t')) { sep = '\t'; add(s3, 'err', n, "Le colonne sono separate da tabulazioni invece che da virgole.", { fix: { sep: [n, '\t'] } }); } else add(s3, 'err', n, 'Le colonne non sono separate da virgole.', { how: "I valori di ogni riga vanno separati da una virgola, per esempio 'FLT_0001_001,DEMO,Faglia del Monte'. Esporta di nuovo la tabella come CSV." }); }
      const p = parseCSV(text, ','), hdr = (p.rows[0] || []).map(h => h);
      const pv = sep === ',' ? p : parseCSV(text, sep), H = (pv.rows[0] || []).map(h => h.trim());
      const data = pv.rows.slice(1).map((r, i) => ({ r, line: pv.lines[i + 1] || i + 2 })).filter(o => !(o.r.length === 1 && o.r[0] === ''));
      const obj = data.map(o => { const m = { _line: o.line }; H.forEach((h, k) => m[h] = o.r[k] === undefined ? undefined : o.r[k]); return m; });
      T[n] = { H, rows: obj, raw: hdr, sep };
      const miss = spec.cols.filter(c => !hdr.includes(c)), ext = hdr.filter(c => !spec.cols.includes(c));
      // con il separatore sbagliato le colonne sembrano mancare: si guarda l'intestazione letta con quello giusto
      const P = headerPlan(n, pv.rows), sepBad = sep !== ',', sepFix = sepBad ? { sep: [n, sep] } : {};
      const hdrFix = Object.assign({ hdr: [n, P.data] }, sepFix, P.guess ? { guess: true } : {});
      T[n].plan = P; T[n].hdrFix = hdrFix;
      const q = a => a.map(c => `'${c}'`).join(', ');
      // colonne mancanti o in più che non si sistemano da sole: la tabella del format è stata modificata, conviene ripartire da quella (fmt: app.js aggiunge i link)
      const oneCol = P.raw.length === 1, fmtTip = "Probabilmente la tabella del format è stata modificata. La cosa più sicura è ripartire da quella originale: copia i tuoi valori ognuno nella sua colonna, senza aggiungere, togliere o rinominare colonne, e salva di nuovo il CSV.";
      if (miss.length) {
        const m = P.miss, add2 = P.blank.length && P.blank.every(uomOf) ? (P.blank.length === 1 ? ` Viene aggiunta con l'unità '${uomOf(P.blank[0])}'.` : ' Vengono aggiunte con le unità previste.') : P.blank.length ? ` ${P.blank.length === 1 ? (m.length === 1 ? 'Viene aggiunta' : `Viene aggiunta '${P.blank[0]}'`) : 'Vengono aggiunte'} senza dati: ${P.blank.length === 1 ? 'compilala' : 'compilale'} se li hai.` : '';
        if (!m.length) add(s3, 'err', n, 'Le colonne non si riconoscono, perché il separatore è sbagliato.', { fix: sepFix });
        else add(s3, 'err', n, `${m.length === 1 ? 'Manca la colonna' : `Mancano ${m.length} colonne:`} ${q(m)}.` + (P.hand.length ? '' : add2), P.hand.length ? { fmt: !oneCol, how: !P.raw.some(h => spec.cols.includes(h)) && oneCol ? 'Dipende dal separatore: separa i valori con una virgola e le colonne verranno riconosciute.' : (oneCol ? '' : fmtTip + ' In alternativa correggi il tuo file: ') + (P.hand.length === 1 ? `${oneCol ? 'A' : 'a'}ggiungi '${P.hand[0]}' nella prima riga, con il nome scritto esattamente così, e il valore in tutte le righe.` : `${oneCol ? 'A' : 'a'}ggiungi ${P.hand.length === m.length ? 'le colonne' : q(P.hand)} nella prima riga, con i nomi scritti esattamente così, e i valori in tutte le righe.`) + (P.keep.length ? ' Se la colonna c\'è ma ha un altro nome, basta correggere il nome.' : P.dup ? ` Nella prima riga '${P.dup}' compare due volte: forse una delle due è la colonna che manca.` : '') } : { fix: hdrFix });
      }
      if (ext.length) {
        const e = P.ext, man = P.keep.length;
        if (!e.length) add(s3, 'err', n, 'La prima riga viene letta come un\'unica colonna, perché il separatore è sbagliato.', { fix: sepFix });
        else add(s3, 'err', n, `${e.length === 1 ? 'C\'è una colonna non prevista' : `Ci sono ${e.length} colonne non previste`}: ${e.map(x => (x.h.trim() === '' ? 'una senza nome' + (x.drop ? ' e vuota' : '') : `'${x.h}'`) + (x.to ? ` (è '${x.to}'${x.h.trim() === x.to ? ' con uno spazio in più' : x.h.trim().toLowerCase() === x.to ? ' con le maiuscole' : ' scritto male?'})` : '')).join(', ')}.`, man ? { fmt: !oneCol && !P.hand.length, how: oneCol ? 'Dipende dal separatore: la prima riga viene letta tutta insieme.' : (P.hand.length ? '' : fmtTip + ' In alternativa correggi il tuo file. ') + 'Se il nome è sbagliato, correggilo nella prima riga. Se la colonna è in più, toglila dal CSV con tutti i suoi valori.' } : { fix: hdrFix });
      }
      if (!miss.length && !ext.length && hdr.join() !== spec.cols.join()) add(s3, 'warn', n, "Le colonne ci sono tutte, ma in un ordine diverso da quello delle linee guida. Il notebook lo accetta. Ogni colonna si sposta con i suoi dati: controlla che i valori corrispondano ai nomi delle colonne.", P.full ? { extra: true, fix: hdrFix } : { extra: true, how: "Per sicurezza usa l'ordine delle linee guida. C'è anche una colonna ripetuta o una riga con un numero diverso di valori: sistema prima quella." });
      const bad = []; p.rows.slice(1).forEach((r, i) => { if (r.length !== spec.cols.length && !(i === p.rows.length - 2 && r.length === 1 && r[0] === '')) bad.push(r.length === 1 && r[0] === '' ? `la riga ${p.lines[i + 1]} è vuota` : `la riga ${p.lines[i + 1]} ha ${PL(r.length, 'un solo valore', 'valori')} invece di ${spec.cols.length}`); });
      if (bad.length) add(s3, 'err', n, ...detail(PL(bad.length, 'Una riga non ha tanti valori quante sono le colonne', 'righe non hanno tanti valori quante sono le colonne'), bad, P.full && pv.rows.slice(1).every((r, i) => !(r.length === 1 && r[0] === '') || i === pv.rows.length - 2) ? { fix: hdrFix } : P.rect && P.raw.length !== spec.cols.length && !sepBad && !bad.some(b => /vuota$/.test(b)) ? { how: 'Dipende dalle colonne mancanti o in più: sistemate quelle, anche le righe tornano a posto.' } : { how: "Se i valori sono troppi, di solito c'è una virgola dentro un testo o un decimale scritto con la virgola: togli la virgola dal testo e usa il punto nei numeri. Se sono pochi, manca una virgola: anche una cella vuota vuole la sua. Le righe vuote vanno cancellate." }));
      for (const [c, L] of Object.entries(spec.len)) {
        if (!H.includes(c)) continue;
        const long = obj.filter(o => String(isNA(o[c]) ? 'nan' : o[c]).length > L);
        if (long.length) add(s3, 'err', n, ...column(c, `un testo supera il limite di ${L} caratteri`, `testi superano il limite di ${L} caratteri`, long, { how: `Il limite va rispettato, spazi compresi: accorcia il testo in '${c}'.` }));
      }
      if (!R.files[n] || !R.files[n].struttura) add(s3, 'ok', n, `${obj.length} righe, ${H.length} colonne`);
    }
    R.tables = T;

    /* 4. valori numerici */
    const s4 = sec('numeri', 'Valori numerici e unità', 'Giaciture intere in gradi (deg), rigetti decimali in millimetri (mm), rake e pitch interi in gradi.');
    const num = v => !isNA(v) && /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(v.trim());
    const intLike = v => num(v) && Number.isInteger(Number(v));
    // scritture usate al posto di un dato che manca: nelle colonne numeriche la cella va lasciata vuota (linee guida §3.2, notebook e Geo-IT3D)
    const noData = v => /^(n\.?\s?[dacr]\.?|n\/[dac]|nodata|no data|non (disponibile|determinato|definito|noto)|sconosciuto|unknown|-+|–|—|\?+|\.+)$/i.test(v.trim()) || !v.trim();
    const numCheck = (n, fields, test, what, uomFields, uom, how) => {
      const t = T[n]; if (!t) return; let errs = 0;
      for (const c of fields) { if (!t.H.includes(c)) continue; const b = t.rows.filter(o => !isNA(o[c]) && !test(o[c])); if (!b.length) continue; errs++;
        const nd = b.filter(o => noData(o[c])), all = nd.length === b.length, w = [...new Set(nd.map(o => o[c]))];
        const [msg, ext] = column(c, `un valore non è ${what[0]}`, `valori non sono ${what[1]}`, b, all ? { fix: { replace: [n, c, Object.fromEntries(w.map(v => [v, '']))] } } : { how: nd.length ? `Dove il dato manca (${w.map(v => `'${v}'`).join(', ')}) cancella il testo e lascia la cella vuota. Per gli altri valori: ${how[0].toLowerCase() + how.slice(1).replace(" Se il dato manca lascia la cella vuota.", "")}` : how });
        if (all) { const s = 'Se il dato non si conosce la cella va lasciata vuota: \'nd\' è ammesso solo in altre colonne.'; if (ext.more) ext.more = ext.more.concat(s); add(s4, 'err', n, ext.more ? msg : `${msg} ${s}`, ext); } else add(s4, 'err', n, msg, ext);
      }
      for (const c of uomFields) { if (!t.H.includes(c)) continue; const b = t.rows.filter(o => !isNA(o[c]) && o[c].toUpperCase() !== uom.toUpperCase()); if (b.length) { errs++; const syn = SYN[uom], m = {}; b.forEach(o => { if (syn.includes(o[c].trim().toLowerCase())) m[o[c]] = uom; }); const ok = b.every(o => m[o[c]]); add(s4, 'err', n, ...column(c, `l'unità di misura deve essere '${uom}', ma c'è un valore diverso`, `unità di misura diverse da '${uom}'`, b, ok ? { fix: { replace: [n, c, m] } } : { how: `Qui si scrive solo '${uom}'. Attenzione: se i valori sono in un'altra unità, vanno prima convertiti in ${uom === 'mm' ? 'millimetri' : 'gradi'}.` })); } }
      for (const c of uomFields) { if (t.H.includes(c) && t.rows.length && t.rows.every(o => isNA(o[c]))) { errs++; add(s4, 'err', n, `La colonna '${c}' è tutta vuota e il notebook si ferma quando la legge. Ci va scritto '${uom}', anche dove il valore manca.`, { fix: { fillUom: [n, c, uom] } }); } }
      return errs;
    };
    const INT = "Scrivi i gradi come numero intero, per esempio 45: niente decimali, simbolo ° o lettere. Se il dato manca lascia la cella vuota.";
    for (const n of ['main_fault_derived_attributes.csv', 'main_horizon_derived_attributes.csv']) {
      if (!T[n]) continue;
      const e = numCheck(n, ['mean_dip_azimuth', 'mean_dip', 'mean_strike'], intLike, ['un numero intero', 'numeri interi'], ['mean_dip_azimuth_uom', 'mean_dip_uom', 'mean_strike_uom'], 'deg', INT);
      const rng = [['mean_dip', 0, 90], ['mean_dip_azimuth', 0, 360], ['mean_strike', 0, 360]];
      for (const [c, a, b] of rng) { const o = T[n].rows.filter(r => num(r[c]) && (Number(r[c]) < a || Number(r[c]) > b)); if (o.length) add(s4, 'warn', n, ...column(c, `un valore non è fra ${a} e ${b} gradi`, `valori non sono fra ${a} e ${b} gradi`, o, { extra: true, how: c === 'mean_dip' ? "L'inclinazione va da 0 (orizzontale) a 90 (verticale). Controlla di non averla scambiata con l'immersione (mean_dip_azimuth)." : `Gli angoli rispetto al nord vanno da 0 a 360 gradi, senza segno meno: controlla i valori di '${c}'.` })); }
      if (!e) add(s4, 'ok', n, 'Giaciture e unità corrette');
    }
    {
      const n = 'main_fault_kinematics_attributes.csv';
      if (T[n]) {
        const fl = ['net_slip', 'hor_throw', 'ver_throw', 'str_slip', 'heave', 'dip_slip'];
        let e = numCheck(n, fl, num, ['un numero', 'numeri'], ['net_slip_uom', 'hor_throw_uom', 'ver_throw_uom', 'str_slip_uom', 'heave_uom', 'dip_slip_uom'], 'mm', "Scrivi il rigetto in millimetri con il punto per i decimali, per esempio 120.0: niente virgola, lettere o unità di misura. Se il dato manca lascia la cella vuota.");
        e += numCheck(n, ['rake', 'pitch'], intLike, ['un numero intero', 'numeri interi'], ['rake_uom', 'pitch_uom'], 'deg', INT);
        const q = fl.filter(c => T[n].H.includes(c) && T[n].rows.length && T[n].rows.every(o => !isNA(o[c]) && /^[+-]?\d+$/.test(o[c].trim())));
        if (q.length) add(s4, 'err', n, `${q.length === 1 ? `Colonna '${q[0]}': i rigetti sono scritti` : `Colonne ${q.map(c => `'${c}'`).join(', ')}: i rigetti sono scritti`} senza decimali (es. 120) e il notebook li rifiuta. Vanno scritti con il decimale, anche se è zero (es. 120.0).`, { fix: { decimals: [n, q] } });
        const rk = T[n].rows.filter(r => num(r.rake) && Math.abs(Number(r.rake)) > 180);
        if (rk.length) add(s4, 'warn', n, ...column('rake', 'un valore non è fra −180 e +180 gradi', 'valori non sono fra −180 e +180 gradi', rk, { extra: true, how: 'Il rake si misura sul piano di faglia e va da −180 a +180 gradi: controlla il valore.' }));
        if (!e) add(s4, 'ok', n, 'Rigetti, rake, pitch e unità corretti');
      }
    }

    /* 5. booleani */
    const s5 = sec('booleani', 'Campi vero/falso', 'active_fault, seismogenic_fault e capable_fault ammettono solo TRUE, FALSE o ND.');
    for (const [n, cols] of Object.entries(BOOL)) {
      const t = T[n]; if (!t) continue; let e = 0;
      for (const c of cols) { if (!t.H.includes(c)) continue; const b = t.rows.filter(o => !['TRUE', 'FALSE', 'ND'].includes(String(o[c] === undefined ? '' : o[c]).trim().toUpperCase()) || isNA(o[c])); if (b.length) { e++; add(s5, 'err', n, ...column(c, 'un valore non è TRUE, FALSE o ND', 'valori non sono TRUE, FALSE o ND', b, { how: "Scrivi TRUE per sì, FALSE per no, ND se il dato non c'è: la cella non può restare vuota." })); } }
      if (!e) add(s5, 'ok', n, 'Valori ammessi');
    }

    /* 6. ID */
    const s6 = sec('id', 'Identificativi', 'Formato PREFISSO_XXXX_XXX (FLT, SRF, UNT), ID univoci, stessi ID nei file dello stesso gruppo.');
    const idSets = {};
    for (const [n, cols] of Object.entries(IDS)) {
      const t = T[n]; if (!t) continue; let e = 0;
      for (const [c, pfx] of Object.entries(cols)) {
        if (!t.H.includes(c)) { add(s6, 'err', n, `Non posso controllare gli ID: manca la colonna '${c}'.`, t.plan.has(c) ? { fix: t.hdrFix } : { how: 'Aggiungi la colonna, con il nome scritto esattamente così nella prima riga.' }); e++; continue; }
        const re = new RegExp('^' + pfx + '_\\d{4}_\\d{3}$'), bad = [];
        for (const o of t.rows) {
          const v = isNA(o[c]) ? 'nan' : o[c];
          if (n === 'main_unit_attributes.csv' && c !== 'id' && ['dem', 'nd', 'ND'].includes(v)) { add(s6, 'warn', n, `Colonna '${c}', riga ${o._line}${OBJ_ID.test(o.id || '') ? ` (${o.id})` : ''}: c'è '${v}' al posto dell'ID di una superficie. È ammesso.`, { how: v === 'dem' ? "Niente, se il limite dell'unità è davvero la topografia. Altrimenti scrivi l'ID della superficie." : "Niente, se la superficie non è stata modellata. Altrimenti scrivi il suo ID." }); continue; }
          if (n === 'main_horizon_attributes.csv' && c !== 'id' && v.toLowerCase() === 'nd') { add(s6, 'warn', n, `Colonna '${c}', riga ${o._line}${OBJ_ID.test(o.id || '') ? ` (${o.id})` : ''}: c'è '${v}' al posto dell'ID di un'unità. È ammesso.`, { how: "Niente, se l'unità non è stata modellata. Altrimenti scrivi il suo ID." }); continue; }
          if (n === 'main_horizon_attributes.csv' && c !== 'id' && v === 'dem') { add(s6, 'err', n, `Colonna '${c}', riga ${o._line}${OBJ_ID.test(o.id || '') ? ` (${o.id})` : ''}: qui non si può scrivere 'dem'.`, { how: "Scrivi l'ID dell'unità, per esempio UNT_0001_001, oppure 'nd' se non è stata modellata. 'dem' si usa solo in main_unit_attributes.csv." }); e++; continue; }
          if (!re.test(v)) bad.push(o);
        }
        if (bad.length) { e++; add(s6, 'err', n, ...column(c, `un ID non segue lo schema ${pfx}_XXXX_XXX`, `ID non seguono lo schema ${pfx}_XXXX_XXX`, bad, { how: `L'ID è fatto da ${pfx}, quattro cifre e tre cifre, separati da '_': per esempio ${pfx}_0001_001.${c === 'id' ? ' Deve essere uguale negli altri CSV e nel nome della geometria.' : ' Deve essere un ID che esiste nel suo CSV.'}` })); }
        if (c === 'id') {
          const vals = t.rows.map(o => isNA(o.id) ? 'nan' : o.id), seen = new Set(), dup = new Set();
          vals.forEach(v => seen.has(v) ? dup.add(v) : seen.add(v));
          if (dup.size) { e++; add(s6, 'err', n, ...column('id', 'un ID è ripetuto', 'righe usano un ID ripetuto', t.rows.filter(o => dup.has(isNA(o.id) ? 'nan' : o.id)), { how: 'Ogni riga deve avere un ID diverso. Se la riga è doppia cancellane una; se sono oggetti diversi dai a uno dei due un ID nuovo, anche negli altri CSV e nel file .ts.' })); }
          idSets[n] = seen;
        }
      }
      if (!e) add(s6, 'ok', n, `${idSets[n] ? idSets[n].size : 0} ID validi e univoci`);
    }
    for (const [g, files] of Object.entries(GROUPS)) {
      const have = files.filter(f => idSets[f]); if (have.length < 2) continue;
      const ref = idSets[have[0]];
      for (const f of have.slice(1)) {
        const nome = x => x === 'nan' ? '(riga senza ID)' : x, no = [...ref].filter(x => !idSets[f].has(x)).map(nome), solo = [...idSets[f]].filter(x => !ref.has(x)).map(nome);
        if (no.length || solo.length) add(s6, 'err', f, ...detail(`Gli ID non sono gli stessi di ${have[0]}`, [no.length && `${no.length === 1 ? 'manca' : 'mancano'} qui ${list(no)}`, solo.length && `${solo.length === 1 ? 'c\'è' : 'ci sono'} solo qui ${list(solo)}`].filter(Boolean), { ids: no.concat(solo).filter(x => OBJ_ID.test(x)), how: `I due file devono descrivere gli stessi oggetti, una riga per ciascuno. Aggiungi la riga che manca (le misure che non hai restano vuote) o togli quella in più; se un ID è scritto in modo diverso, correggilo.` }));
      }
    }
    // extra: riferimenti a ID esistenti
    const srf = idSets['main_horizon_attributes.csv'], unt = idSets['main_unit_attributes.csv'];
    const refCheck = (n, cols, set, what) => { const t = T[n]; if (!t || !set) return; for (const c of cols) { if (!t.H.includes(c)) continue; const b = t.rows.filter(o => !isNA(o[c]) && /^[A-Z]{3}_\d{4}_\d{3}$/.test(o[c]) && !set.has(o[c])); if (b.length) add(s6, 'warn', n, ...column(c, `un ID non esiste fra ${what}`, `ID non esistono fra ${what}`, b, { extra: true, how: `Controlla che l'ID in '${c}' sia scritto bene. Se è giusto, aggiungi la riga che manca.` })); } };
    refCheck('main_unit_attributes.csv', ['id_surface_top', 'id_surface_bottom'], srf, 'le superfici di main_horizon_attributes.csv');
    // horizons.ts e la sua tabella mancano, ma le unità citano delle superfici: di solito sono stati dimenticati
    if (R.absent.includes('horizons.ts') && !srf && T['main_unit_attributes.csv']) {
      const t = T['main_unit_attributes.csv'], cite = [...new Set(t.rows.flatMap(o => [o.id_surface_top, o.id_surface_bottom]).filter(v => /^SRF_\d{4}_\d{3}$/.test(v || '')))];
      if (cite.length) add(s6, 'warn', 'main_unit_attributes.csv', `Le unità citano ${PL(cite.length, 'una superficie', 'superfici')} (${list(cite)}), ma nel pacchetto non ci sono horizons.ts e la sua tabella: forse li hai dimenticati.`, { extra: true, ids: cite, how: "Aggiungi horizons.ts e le tabelle main_horizon_*.csv. Se le superfici non sono state modellate, scrivi 'nd' al posto del loro ID." });
    }
    refCheck('main_horizon_attributes.csv', ['id_ref_unit_up', 'id_ref_unit_down'], unt, 'le unità di main_unit_attributes.csv');

    /* 7. codici */
    const s7 = sec('codici', 'Codici dei vocabolari', 'Ogni campo codificato deve usare un codice delle codelist (per i colori, un numero della palette).');
    // 'nd' e simili vogliono dire "dato mancante": non vanno mai scambiati per un codice scritto male (nd → IND0)
    const none = v => /^(n\.?\s?[dacr]\.?|n\/[dac]|nodata|no data|-+|–|—|\?+|\.+)$/i.test(v.trim());
    // codici del Manuale Cromatico per la stampa del foglio (Quaderno 15, §11.2): tassello di 6 cifre che comincia con il timbro (1–96), o colore primario I–XIV con la percentuale
    const manual = v => /^\d{6}$/.test(v.trim()) && +v.trim().slice(0, 2) >= 1 && +v.trim().slice(0, 2) <= 96 ? 1 : /^(I{1,3}|IV|VI{0,3}|IX|XI{0,3}|XIV)\s*\d{1,3}\s*%$/i.test(v.trim()) ? 2 : 0;
    const near = (v, dom) => { if (none(v)) return []; const L = D.domains[dom] || []; return L.map(c => [c, lev(v, c)]).sort((a, b) => a[1] - b[1]).slice(0, 3).filter(x => x[1] <= Math.max(2, v.length / 2)).map(x => x[0]); };
    for (const [n, cols] of Object.entries(CODES)) {
      const t = T[n]; if (!t) continue; let e = 0;
      for (const c of cols) {
        if (!t.H.includes(c)) { add(s7, 'err', n, `Non posso controllare i codici: manca la colonna '${c}'.`, t.plan.has(c) ? { fix: t.hdrFix } : { how: 'Aggiungi la colonna, con il nome scritto esattamente così nella prima riga.' }); e++; continue; }
        const dom = D.domains[c]; if (!dom) continue;
        const isColor = c.startsWith('color_');
        const valid = new Set(dom.map(x => isColor ? String(parseInt(x, 10)) : x.trim().toLowerCase()));
        const vals = t.rows.filter(o => !isNA(o[c]));
        const b = vals.filter(o => !valid.has(isColor ? (intLike(o[c]) ? String(Number(o[c])) : '') : o[c].trim().toLowerCase()));
        if (isColor && b.length) {
          e++; const u = [...new Set(b.map(o => o[c]))], mc = u.filter(manual), noInt = b.every(o => !intLike(o[c]));
          const pal = c === 'color_fault' ? "Nei modelli 3D il colore di una faglia è il numero della Tabella 5 delle linee guida, scelto in base al tipo di faglia, per esempio 100 per una faglia normale." : "Nei modelli 3D il colore è il numero della Tabella 2 delle linee guida, scelto in base all'età; fanno eccezione le rocce plutoniche e vulcaniche (79–82) e quelle metamorfiche (84, 86, 87, 90).";
          const why = mc.length ? `${mc.slice(0, 2).map(v => `'${v}'`).join(' e ')}${mc.length > 1 ? ' sembrano codici' : ' sembra un codice'} del Manuale Cromatico, che serve per stampare il foglio geologico (Quaderno 15, §11.2), non per i modelli 3D. ` : 'Non si possono usare il nome del colore, il codice esadecimale o i valori RGB. ';
          add(s7, 'err', n, ...column(c, noInt ? 'un colore non è un numero intero' : 'un colore non esiste nella palette', noInt ? 'colori non sono numeri interi' : 'colori non esistono nella palette', b, { badcol: true, how: `${why}${pal} I numeri sono in «Cerca un codice».` }));
          continue;
        }
        if (b.length) {
          e++; const u = [...new Set(b.map(o => o[c]))];
          const sug = u.slice(0, 3).map(v => { const s = near(v.trim(), c); return s.length ? `'${v}' → forse ${s.map(x => x + (D.labels[x] ? ' (' + D.labels[x][0] + ')' : '')).join(' o ')}` : ''; }).filter(Boolean).join('; ');
          const m = {}; u.forEach(v => { const s1 = near(v.trim(), c); if (s1.length && lev(v.trim(), s1[0]) <= Math.min(2, Math.floor(v.trim().length / 3)) && (s1.length === 1 || lev(v.trim(), s1[1]) > lev(v.trim(), s1[0]))) m[v] = s1[0]; });
          const [msg, ext] = column(c, 'un codice non esiste nella codelist', 'righe hanno un codice che non esiste nella codelist', b), nd = u.filter(none), may = /_method$/.test(c);
          add(s7, 'err', n, msg + (sug ? `${ext.more ? '' : ' '}${ext.more ? '' : `Suggerimento: ${sug}.`}` : ''), { more: ext.more && sug ? ext.more.concat(`suggerimento: ${sug}`) : ext.more, ids: ext.ids, how: (nd.length ? `${nd.map(v => `'${v}'`).join(', ')} qui non è ammesso: ${may ? 'se il dato non si conosce lascia la cella vuota.' : /^age_/.test(c) ? "l'età va sempre indicata; se non si conosce quella precisa, usa il codice di un'epoca o di un periodo." : 'serve un codice.'} ` : '') + `Scegli il codice giusto dalla lista qui nella pagina, oppure cercalo in «Cerca un codice» e scrivilo nella colonna '${c}'. Va scritto il codice, non la descrizione.`, codes: c, bad: u, fix: u.every(v => m[v]) ? { replace: [n, c, m], guess: true } : null });
        }
      }
      if (!e) add(s7, 'ok', n, 'Tutti i codici sono nelle codelist');
    }
    // extra: code_model coerente
    const cms = new Set(); Object.values(T).forEach(t => t.rows.forEach(o => { if (!isNA(o.code_model)) cms.add(o.code_model.trim()); }));

    /* 8. GOCAD */
    const s8 = sec('gocad', 'Geometrie GOCAD', 'Come sono scritti i file .ts: righe ammesse, vertici e triangoli completi, nomi uguali agli ID dei CSV (la topografia in dem.ts si chiama "dem").');
    // file troppo grandi per il browser: app.js ne legge solo l'inizio (skip = { size }), qui si spiega perché e cosa fare
    R.skipped = Object.keys(byName).filter(n => byName[n].skip && REQUIRED.includes(n));
    for (const n of R.skipped) {
      const gb = b => (b / 1e9).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + ' GB', sz = byName[n].skip.size, st = n === 'dem.ts' ? gridStep(byName[n].bytes) : 0;
      const more = ['perché: il browser non ha abbastanza memoria per un file così, e probabilmente avrebbe problemi anche Geo-IT3D'];
      if (st) more.push(`quanto è fitto: nei primi vertici c'è un punto ogni ${st.toLocaleString('it-IT', { maximumFractionDigits: 1 })} m circa${st < 9 ? '; TINITALY, il DEM di riferimento delle linee guida, ne ha uno ogni 10 m' : ''}`);
      const to = [10, 20, 40].filter(v => st && v > st * 1.5).slice(0, 2).map(v => `a ${v} m circa ${gb(sz * (st / v) ** 2)}`);
      add(s8, 'warn', n, `Il file è troppo grande (${gb(sz)}): non l'ho caricato e non è stato controllato.`, { extra: true, block: true, skip: true, more, how: (n === 'dem.ts' ? `Ricampiona il DEM con un passo più largo e ritaglialo sull'area del modello${to.length ? ` (il file peserebbe, ${to.join(', ')})` : ''}, poi esportalo di nuovo` : 'Semplifica le superfici nel software di modellazione, riducendo il numero di triangoli, ed esporta di nuovo il file') + `. Poi ricarica qui solo ${n}.` });
    }
    const bbox = {};
    for (const n of ['dem.ts', 'faults.ts', 'horizons.ts', 'units.ts']) {
      if (!txt[n]) continue;
      const text = txt[n].text, objs = txt[n].objs || parseTS(text); let e = 0;
      if (!objs.length) { const f = headerFixer(n), can = parseTS(text.split(/\r?\n/).map(f.line).filter(l => l !== null).join('\n')).length; if (can) { add(s8, 'err', n, "Non trovo nessuna geometria: l'intestazione degli oggetti è scritta male e il nome non si legge.", { fix: { tshdr: n } }); continue; } add(s8, 'err', n, "Non trovo nessuna geometria: nessun oggetto ha la riga 'name:'.", { how: `${GOCAD[n] ? `Ogni geometria comincia con la riga 'GOCAD TSurf 1' e ha nell'intestazione il suo nome, uguale all'id del CSV: per esempio 'name:${GOCAD[n].pfx}_0001_001'` : "Il file comincia con la riga 'GOCAD TSurf 1' e ha nell'intestazione il nome della topografia, che è 'name:dem'"}. Se il file è vuoto o binario, esporta di nuovo in formato GOCAD TSurf di testo.` }); continue; }
      for (const k of checkKeywords(text, txt[n].nums).slice(0, 20)) { e++; add(s8, 'err', n, `Riga ${k.line}: ${k.msg}.`, Object.assign({ how: keywordHelp(k.w, k.line) }, /^P?ATOM$/.test(k.w) ? { fix: { tsatom: n } } : k.hdr ? { fix: { tshdr: n } } : {})); }
      let nv = 0, nt = 0; const bb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (const o of objs) {
        nv += o.ids.length; nt += o.tri.length;
        if (o.bad.length) { e++; add(s8, 'err', n, `${o.name}: ${o.bad.length === 1 ? 'una riga di vertici o triangoli non si legge (riga' : `${o.bad.length} righe di vertici o triangoli non si leggono (righe`} ${rowsTxt(o.bad)}).`, { how: "Un vertice si scrive 'VRTX numero X Y Z', un triangolo 'TRGL a b c'. In quelle righe cerca un numero mancante, una lettera o la virgola al posto del punto decimale." }); }
        if (!o.ids.length) { e++; add(s8, 'err', n, `${o.name}: l'oggetto è vuoto, non ha vertici.`, { how: 'Esporta di nuovo questa superficie. Se non serve, toglila dal file e togli la sua riga dal CSV.' }); continue; }
        if (!o.tri.length && !o.tet.length) { e++; add(s8, 'err', n, `${o.name}: ci sono i vertici ma nessun triangolo, quindi non è una superficie.`, { how: 'Di solito è stata esportata una nuvola di punti o una linea: esporta la superficie triangolata (TSurf).' }); }
        const big = o.big ? bigMesh(o) : null, ids = new Map(o.big && !o.tet.length ? [] : Array.from(o.ids, (id, k) => [id, k]));
        const miss = big ? big.miss : o.tri.filter(t => !t.every(v => ids.has(v))), degen = big ? big.degen : o.tri.filter(t => t[0] === t[1] || t[0] === t[2] || t[1] === t[2]);
        const tmiss = o.tet.filter(t => !t.every(v => ids.has(v))), tdeg = o.tet.filter(t => new Set(t).size < 4);
        if (miss.length) { e++; add(s8, 'err', n, `${o.name}: ${miss.length === 1 ? 'un triangolo richiama' : `${miss.length} triangoli richiamano`} vertici che non esistono (es. ${miss.slice(0, 3).map(t => 'TRGL ' + t.join(' ')).join(', ')}).`, { how: 'I tre numeri dopo TRGL devono essere numeri di vertici (VRTX) dello stesso oggetto. Di solito il file è stato tagliato o unito a mano: esporta di nuovo la superficie.' }); }
        if (degen.length) { e++; add(s8, 'err', n, `${o.name}: ${degen.length === 1 ? 'un triangolo usa' : `${degen.length} triangoli usano`} due volte lo stesso vertice, quindi ${degen.length === 1 ? 'ha' : 'hanno'} area nulla (es. ${degen.slice(0, 3).map(t => 'TRGL ' + t.join(' ')).join(', ')}).`, { how: 'Cancella quelle righe TRGL: non disegnano niente, quindi la superficie non cambia. In alternativa usa la pulizia della mesh del software di modellazione.' }); }
        if (tmiss.length) { e++; add(s8, 'err', n, `${o.name}: ${tmiss.length} tetraedri richiamano vertici che non esistono.`, { how: 'I quattro numeri dopo TETRA devono essere numeri di vertici (VRTX) dello stesso oggetto: esporta di nuovo il volume.' }); }
        if (tdeg.length) { e++; add(s8, 'err', n, `${o.name}: ${tdeg.length} tetraedri usano due volte lo stesso vertice, quindi hanno volume nullo.`, { how: 'Cancella quelle righe TETRA o usa la pulizia della mesh del software di modellazione.' }); }
        const zs = new Set(); for (let k = 2; k < o.xyz.length && zs.size < 4; k += 3) zs.add(o.xyz[k]);
        if (zs.size < 4) add(s8, 'warn', n, `${o.name}: i vertici hanno meno di 4 quote diverse, la superficie sembra piatta.`, { how: 'Se è davvero orizzontale non fare niente. Altrimenti controlla che le quote (Z) siano state esportate.' });
        for (let k = 0; k < o.xyz.length; k += 3) { for (let a = 0; a < 3; a++) { const v = o.xyz[k + a]; if (v < bb[a]) bb[a] = v; if (v > bb[a + 3]) bb[a + 3] = v; } }
        const idx = big ? big.idx : []; if (!big) for (const t of o.tri) if (t.every(v => ids.has(v)) && !(t[0] === t[1] || t[0] === t[2] || t[1] === t[2])) idx.push(ids.get(t[0]), ids.get(t[1]), ids.get(t[2]));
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
          // nessun nome in comune: va detto chiaramente che le geometrie restano senza attributi
          if (onlyC.length && !names.some(x => csvIds.has(x))) add(s8, 'warn', n, `Nessuna geometria è collegata ai suoi attributi: i nomi in ${n} (es. ${names.slice(0, 2).map(x => `'${x}'`).join(', ')}) non corrispondono a nessun id di ${sp.csv} (es. ${onlyC.slice(0, 2).map(x => `'${x}'`).join(', ')}).`, { how: `Gli attributi ci sono, ma senza lo stesso nome non si sa di quale geometria sono: in ${n} scrivi dopo 'name:' l'id della riga corrispondente del CSV. Finché non coincidono i colori non si possono controllare, e nell'anteprima 3D queste geometrie sono in fucsia.`, nolink: true });
          else if (onlyC.length) add(s8, 'warn', n, `${onlyC.length === 1 ? `Una riga di ${sp.csv} non ha` : `${onlyC.length} righe di ${sp.csv} non hanno`} la geometria in ${n}: ${list(onlyC, 3)}.`, { how: `Esporta in ${n} anche queste geometrie, con il nome uguale all'id. Se ci sono già ma con un nome diverso, correggi il nome. Se non fanno parte del modello, togli le righe dal CSV.` });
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
        const used = new Set();
        for (const [k0, ty] of Object.entries(DESCRIPTOR)) {
          const k = !(k0 in j) && ALT[k0] in j ? ALT[k0] : k0; used.add(k);
          if (!(k in j)) { e++; add(s9, 'err', 'descriptor.json', `Campo obbligatorio mancante: '${k}'.`); continue; }
          const v = j[k];
          if (ty === 'date') { if (typeof v !== 'string') { e++; add(s9, 'err', 'descriptor.json', `'${k}': deve essere una stringa con data ISO (es. 2025-06-30T00:00:00).`); } else if (!iso(v)) { e++; const d = v.trim().match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/); const to = d ? `${d[3]}-${d[2].padStart(2, '0')}-${d[1].padStart(2, '0')}T00:00:00` : null; add(s9, 'err', 'descriptor.json', `'${k}': formato data non valido ('${v}'). Usa AAAA-MM-GG o AAAA-MM-GGThh:mm:ss.` + (to ? ` Diventerebbe ${to}.` : ''), to ? { fix: { json: [k, to] } } : null); } }
          else if (ty === 'null') { if (v !== null) { e++; add(s9, 'err', 'descriptor.json', `'${k}': deve essere null.`, v === '' ? { fix: { json: [k, null] } } : null); } }
          else if (ty === 'dict') { if (!v || typeof v !== 'object' || Array.isArray(v)) { e++; add(s9, 'err', 'descriptor.json', `Tipo errato in '${k}': atteso un oggetto { … }, trovato ${Array.isArray(v) ? 'una lista' : typeof v === 'string' ? 'una stringa' : String(v)}.`); } }
          else if (typeof v !== 'string') { e++; add(s9, 'err', 'descriptor.json', `Tipo errato in '${k}': attesa una stringa.`); }
        }
        Object.keys(j).filter(k => !used.has(k)).forEach(k => add(s9, 'warn', 'descriptor.json', `Campo non previsto: '${k}'.`));
        if (typeof j.code === 'string' && cms.size && ![...cms].every(c => c === j.code)) add(s9, 'warn', 'descriptor.json', `Il code del descriptor ('${j.code}') è diverso dal code_model dei CSV (${list([...cms])}).`, { extra: true });
        // linee guida §5: name è il nome sintetico del modello, al massimo 15 caratteri
        if (typeof j.name === 'string' && j.name.trim().length > 15) add(s9, 'warn', 'descriptor.json', `Il nome del modello ('name') supera il limite di 15 caratteri: '${j.name}' ne ha ${j.name.trim().length}.`, { extra: true, how: "Il limite va rispettato, spazi compresi: scrivi in 'name' un nome breve e metti quello completo in 'description'." });
        if (!e) add(s9, 'ok', 'descriptor.json', 'Struttura corretta');
        R.descriptor = j;
      }
    }
    if (cms.size > 1) add(s3, 'warn', null, `Nei CSV la colonna 'code_model' ha valori diversi: ${list([...cms])}.`, { extra: true, how: 'Di solito il pacchetto descrive un solo modello: scrivi lo stesso codice in tutte le righe di tutti i CSV, uguale al code del descriptor.json.' });

    /* 10. colori ed età secondo le linee guida (tutta verifica aggiuntiva) */
    const s10 = sec('carg', 'Colori, trasparenza ed età', 'Verifica aggiuntiva dalle linee guida ISPRA: colore delle faglie per tipo (Tabella 5), colore di superfici e unità per età o tipo di roccia (Tabella 2), valori di color_tone, ordine cronologico delle età di superfici e unità.');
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
        if (bad.length) add(s10, 'warn', nf, ...detail(`Il colore (color_fault) non corrisponde al tipo di faglia (type_fault) in ${PL(bad.length, 'una faglia', 'faglie')}`, bad.map(x => `${x.o.id} è ${x.o.type_fault}${D.labels[x.o.type_fault] ? ` (${nm(x.o.type_fault)})` : ''}: il colore previsto è ${x.want}, ${C.kinematics[x.want]}, ma ${isNA(x.o.color_fault) ? 'la cella è vuota' : `c'è ${x.o.color_fault}`}`), { extra: true, kind: 'color', ids: ids(bad.map(x => x.o)), fix: { cells: [nf, 'color_fault', bad.map(x => [x.o._line, String(x.want)])] } }));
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
        const wrongCol = [], wrongRock = [], wrongTone = [], inverted = [], pal = new Set((D.domains[cc] || []).map(Number));
        // "coerenti" si dice solo se ogni riga ha un colore della palette e le due età
        const all = t.rows.every(o => pal.has(colOf(o[cc])) && ageOf(o[older]) && ageOf(o[younger]));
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
        if (wrongCol.length) add(s10, 'warn', n, ...detail(`Il colore (${cc}) non corrisponde all'età in ${PL(wrongCol.length, n === 'main_unit_attributes.csv' ? "un'unità" : 'una superficie', many)}`, wrongCol.map(x => `${lab(x)} ha ${x.col}${x.sug ? `, per ${nm(x.sug[1])} il colore è ${x.sug[0]}` : ''}`), { extra: true, kind: 'color', ids: ids(wrongCol.map(x => x.o)), how: `In '${cc}' scrivi il colore dell'età (Tabella 2). Solo per le rocce plutoniche e vulcaniche (79–82) e metamorfiche (84, 86, 87, 90) il colore dipende dal tipo di roccia.` }));
        if (wrongRock.length) add(s10, 'warn', n, ...detail(`Il colore è quello delle rocce ${wrongRock[0].rk === 'igneous' ? 'plutoniche o vulcaniche' : 'metamorfiche'}, ma la litologia è di altro tipo, in ${PL(wrongRock.length, n === 'main_unit_attributes.csv' ? "un'unità" : 'una superficie', many)}`, wrongRock.map(x => `${x.o.id} ha colore ${x.col} e litologia ${x.l}${lith ? '' : ' (unità sopra e sotto)'}`), { extra: true, kind: 'color', ids: ids(wrongRock.map(x => x.o)), how: `I colori 79–82 sono per le rocce ignee (codici RI e RV), 84–90 per quelle metamorfiche (RM). Per le altre rocce scrivi in '${cc}' il colore dell'età; se è sbagliata la litologia, correggi quella.` }));
        if (wrongTone.length) add(s10, 'warn', n, ...detail(`La tonalità (color_tone) non è fra quelle previste in ${PL(wrongTone.length, n === 'main_unit_attributes.csv' ? "un'unità" : 'una superficie', many)}`, wrongTone.map(x => `${x.o.id} ha ${x.v}, ${x.ok.length === 1 ? 'è ammesso solo' : 'sono ammessi'} ${x.ok.join(', ')}`), { extra: true, ids: ids(wrongTone.map(x => x.o)), how: `In 'color_tone' va la percentuale del colore: per un periodo solo 100, per un'epoca 100, 70 o 50, per un'età-piano 100, 70, 50, 30 o 10, per le rocce plutoniche, vulcaniche e metamorfiche solo 100.${wrongTone.some(x => String(x.v).trim() === '1') ? ' Se con 1 intendevi "opaco", scrivi 100.' : ''}` }));
        if (inverted.length) add(s10, 'warn', n, ...detail(`Le due età (${older} e ${younger}) sono invertite in ${PL(inverted.length, n === 'main_unit_attributes.csv' ? "un'unità" : 'una superficie', many)}`, inverted.map(x => `${x.id} ha ${older} ${x[older]} (${nm(x[older])}), più recente di ${younger} ${x[younger]} (${nm(x[younger])})`), { extra: true, ids: ids(inverted), how: n === 'main_unit_attributes.csv' ? "In 'age_low' va l'età del letto, la più antica; in 'age_up' quella del tetto, la più recente. Scambia i due codici." : "In 'age_min_surface' va l'età più antica, in 'age_max_surface' la più recente. Scambia i due codici." }));
        if (!wrongCol.length && !wrongRock.length && !wrongTone.length && !inverted.length && t.rows.length && all) add(s10, 'ok', n, 'Colori, color_tone ed età coerenti con le linee guida', X);
      }
      /* cronologia: si segnala solo ciò che è impossibile, cioè intervalli di età che non si toccano nell'ordine sbagliato */
      {
        const HN = 'main_horizon_attributes.csv', UN = 'main_unit_attributes.csv', H = T[HN], U = T[UN];
        // intervallo di età di una riga; null se manca, non è nella codelist o è già segnalato come invertito
        const span = (o, oc, yc) => { const a = ageOf(o[oc]), b = ageOf(o[yc]); if (!a && !b || (a && b && a.b < b.b && a.t < b.t)) return null; const s = [a, b].filter(Boolean), q = [o[yc], o[oc]].filter(ageOf).map(v => nm(String(v).trim().toUpperCase())); return { b: Math.max(...s.map(z => z.b)), t: Math.min(...s.map(z => z.t)), x: [...new Set(q)].join('–') }; };
        const older = (a, b) => a && b && a.t >= b.b; // a è tutta più antica di b
        const has = (t, ...c) => t && c.every(x => t.H.includes(x)), map = (t, oc, yc) => { const m = new Map(); if (has(t, 'id', oc, yc)) t.rows.forEach(o => { if (OBJ_ID.test(o.id || '') && !m.has(o.id)) m.set(o.id, { o, a: span(o, oc, yc) }); }); return m; };
        const SM = map(H, 'age_min_surface', 'age_max_surface'), UM = map(U, 'age_low', 'age_up');
        // numerazione: il primo numero dell'id cresce dal più giovane al più antico
        for (const [n, M, what, pg] of [[HN, SM, 'superfici', 10], [UN, UM, 'unità', 20]]) {
          const g = new Map(); M.forEach((v, id) => { if (!v.a) return; const k = id.slice(0, 8), z = g.get(k); if (!z) g.set(k, { k, b: v.a.b, t: v.a.t, x: [v.a.x], ids: [id] }); else { z.b = Math.max(z.b, v.a.b); z.t = Math.min(z.t, v.a.t); if (!z.x.includes(v.a.x)) z.x.push(v.a.x); z.ids.push(id); } });
          const L = [...g.values()].sort((a, b) => a.k < b.k ? -1 : 1), tx = z => `${z.k} (${z.x.slice(0, 2).join(', ')}${z.x.length > 2 ? '…' : ''})`, bad = [];
          L.forEach((z, i) => { const y = L.slice(i + 1).filter(w => older(z, w)); if (y.length) bad.push({ z, y }); });
          if (bad.length) add(s10, 'warn', n, ...detail(`La numerazione degli id non segue l'ordine delle età`, bad.map(x => `${tx(x.z)} è più antica di ${x.y.slice(0, 2).map(tx).join(' e ')}${x.y.length > 2 ? (x.y.length === 3 ? " e di un'altra" : ` e di altre ${x.y.length - 2}`) : ''}, che ${x.y.length === 1 ? 'ha' : 'hanno'} un numero più alto`), { extra: true, ids: bad.flatMap(x => x.z.ids), ref: `§3.2, ${n}, campo id, pag. ${pg}`, how: `Il primo numero dell'id deve crescere dalle ${what} più giovani alle più antiche: la più giovane è ${n === HN ? 'SRF' : 'UNT'}_0001. Se le età sono giuste, rinumera gli id in tutti i CSV e nei file .ts; se è sbagliata un'età, correggi quella.` }));
        }
        // superfici e unità a contatto: chi sta sopra non può essere tutto più antico di chi sta sotto. Intrusive e metamorfiche non seguono questa regola
        const crys = id => UM.has(id) && /^(RI-IN|RM-)/i.test(UM.get(id).o.type_lithology_main || ''), unit = id => { const u = UM.get(id); return u && u.a && !crys(id) ? u : null; };
        const skip = new Set(); SM.forEach((s, id) => { if (crys(s.o.id_ref_unit_up) || crys(s.o.id_ref_unit_down)) skip.add(id); }); UM.forEach((u, id) => { if (crys(id)) skip.add(u.o.id_surface_top).add(u.o.id_surface_bottom); });
        const seen = new Set(), pH = [], pU = [], iH = new Set(), iU = new Set();
        const top = (s, u) => older(SM.get(s).a, UM.get(u).a), bot = (s, u) => older(UM.get(u).a, SM.get(s).a);
        const a = v => `(${v.a.x})`;
        SM.forEach((s, id) => {
          if (skip.has(id)) return;
          const up = unit(s.o.id_ref_unit_up), dw = unit(s.o.id_ref_unit_down), iu = s.o.id_ref_unit_up, id2 = s.o.id_ref_unit_down;
          if (up && dw && older(up.a, dw.a)) { pH.push(`${id} ha sopra ${iu} ${a(up)}, più antica di ${id2} ${a(dw)} che sta sotto`); iH.add(id); }
          if (up && bot(id, iu)) { pH.push(`${id} ${a(s)} è più recente dell'unità che ha sopra, ${iu} ${a(up)}`); iH.add(id); seen.add(id + iu); }
          if (dw && top(id, id2)) { pH.push(`${id} ${a(s)} è più antica dell'unità che ha sotto, ${id2} ${a(dw)}`); iH.add(id); seen.add(id + id2); }
        });
        UM.forEach((u, id) => {
          if (!unit(id)) return; const st = u.o.id_surface_top, sb = u.o.id_surface_bottom;
          if (SM.has(st) && !skip.has(st) && !seen.has(st + id) && top(st, id)) { pU.push(`${id} ${a(u)} ha al tetto ${st} ${a(SM.get(st))}, che è più antica`); iU.add(id); }
          if (SM.has(sb) && !skip.has(sb) && !seen.has(sb + id) && bot(sb, id)) { pU.push(`${id} ${a(u)} ha al letto ${sb} ${a(SM.get(sb))}, che è più recente`); iU.add(id); }
        });
        const how = "Una superficie non può essere più antica dell'unità che chiude al tetto, né più recente di quella che le sta sopra. Controlla le età e quali unità stanno sopra e sotto. Se la successione è davvero rovesciata, non fare niente.";
        if (pH.length) add(s10, 'warn', HN, ...detail('Le età non sono compatibili con la posizione di superfici e unità', pH, { extra: true, ids: [...iH], ref: `§3.2, ${HN}, campi id_ref_unit_up e id_ref_unit_down, pag. 15`, how }));
        if (pU.length) add(s10, 'warn', UN, ...detail('Le età non sono compatibili con le superfici di tetto e di letto', pU, { extra: true, ids: [...iU], ref: `§3.2, ${UN}, campi id_surface_top e id_surface_bottom, pag. 36`, how }));
      }
      const tones = 'main_fault_attributes.csv';
      if (T[tones] && T[tones].H.includes('color_tone')) { const b = T[tones].rows.filter(o => !isNA(o.color_tone) && !(intLike(o.color_tone) && [100, 70, 50, 30, 10, 0].includes(Number(o.color_tone)))); if (b.length) add(s10, 'warn', tones, ...column('color_tone', 'una tonalità non è fra quelle previste', 'tonalità non sono fra quelle previste', b, { extra: true, how: `In 'color_tone' va la percentuale del colore: 100, 70, 50, 30, 10 o 0.${b.some(o => String(o.color_tone).trim() === '1') ? ' Se con 1 intendevi "opaco", scrivi 100.' : ''}` })); }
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
        if (first !== 'id') add(s11, 'warn', n, `La prima colonna è '${first.slice(0, 40)}' invece di 'id': Geo-IT3D cerca gli ID nella prima colonna e non troverebbe gli attributi.`, T[n] && T[n].H[0] === 'id' && T[n].sep !== ',' ? { extra: true, block: true, fix: { sep: [n, T[n].sep] } } : first === '"id"' ? (parseCSV(text, ',').rows.some(r => r.some(v => /[,\n"]/.test(v))) ? Object.assign({ how: 'Togli le virgolette dai nomi delle colonne e dai valori.' }, BL) : { extra: true, block: true, fix: { unquote: n } }) : T[n] && T[n].sep === ',' && T[n].plan.full ? { extra: true, block: true, fix: T[n].hdrFix } : Object.assign({ how: "Sposta la colonna 'id' al primo posto, con tutti i suoi valori." }, BL));
        if (text.includes('"')) {
          const p = parseCSV(text, ','), withSep = p.rows.some(r => r.some(v => /[,\n"]/.test(v)));
          add(s11, 'warn', n, withSep ? 'Alcuni testi fra virgolette contengono una virgola: Geo-IT3D la prende per un separatore e sposta tutte le colonne che seguono.' : 'Alcuni valori sono fra virgolette: Geo-IT3D le legge come parte del valore e non riconosce i codici.', withSep ? Object.assign({ how: "Togli la virgola da quei testi, per esempio 'Faglia A, ramo nord' diventa 'Faglia A - ramo nord', e togli le virgolette." }, BL) : { extra: true, block: true, fix: { unquote: n } });
        }
      }
      // GOCAD: intestazione come la legge il parser del visualizzatore
      for (const n of ['dem.ts', 'faults.ts', 'horizons.ts', 'units.ts']) {
        if (!txt[n]) continue;
        const text = txt[n].text, lines = text.split('\n'), nums = txt[n].nums, probs = [], parts = [], fixable = [];
        // il server apre il file in UTF-8 e riconosce un oggetto solo se la riga comincia con 'GOCAD TSurf'
        if (txt[n].bom) { probs.push("all'inizio del file c'è un carattere invisibile (BOM), che impedisce di riconoscere la riga 'GOCAD TSurf'"); fixable.push(1); }
        if (!txt[n].utf8) { probs.push('il file non è in UTF-8 (ci sono caratteri accentati in un\'altra codifica)'); fixable.push(1); }
        if (txt[n].cr || /\r/.test(text)) { probs.push('le righe finiscono alla maniera di Windows (CRLF): il nome dell\'oggetto verrebbe letto con un carattere in più'); fixable.push(1); }
        if (/^\s*GOCAD\s+TSolid/m.test(text)) probs.push('ci sono volumi TSolid (tetraedri): Geo-IT3D legge solo superfici TSurf, quindi esporta la superficie che racchiude il volume');
        const first = lines.map(l => l.trim()).find(s => s && !s.startsWith('#'));
        if (first && !/^gocad\s/i.test(first)) probs.push(`la prima riga utile è '${first.slice(0, 30)}' invece di 'GOCAD TSurf 1'`);
        let obj = null, inH = false, wait = false, hn = 0;
        const objs = [], isDem = n === 'dem.ts';
        // can: si corregge togliendo o riscrivendo la riga, perché dell'intestazione conta solo il nome
        const bad = (msg, can) => { if (hn++ < 200) { probs.push(msg); if (can) fixable.push(1); } };
        const name = (s, k) => {
          const m = HNAME.exec(s), v = m && m[1].trim().replace(/^(["'])(.*)\1$/, '$2').trim(); if (!m) return false;
          if (v) obj.name = v; return true;
        };
        lines.forEach((raw, k) => {
          if (nums) k = nums[k] - 1;
          const l = raw.replace(/\r$/, ''); let s = l.trim();
          if (/^gocad\s/i.test(s)) { obj = { line: k + 1, hdr: false, tface: 0, name: null, end: false, atom: 0 }; objs.push(obj); if (inH) bad(`riga ${k + 1}: manca la '}' che chiude l'intestazione`, true); inH = wait = false; if (/^gocad\s+tsurf\b/i.test(s) && !s.startsWith('GOCAD TSurf')) bad(`riga ${k + 1}: '${s.slice(0, 30)}' va scritto esattamente 'GOCAD TSurf 1'`, true); return; }
          if (!obj) return;
          if (wait) { if (!s) return; wait = false; inH = true; bad(`riga ${k + 1}: la '{' va sulla stessa riga di 'HEADER'`, true); if (s === '{') return; s = s.replace(/^\{\s*/, ''); }
          else if (!inH && !obj.hdr && /^HEADER\s*(\{|$)/.test(s)) {
            obj.hdr = true; if (!s.includes('{')) { wait = true; return; }
            inH = true; const r = s.replace(/^HEADER\s*\{/, '').trim(); if (!r) return;
            bad(`riga ${k + 1}: l'intestazione deve andare a capo dopo 'HEADER {'`, true); const q = r.indexOf('}'); name((q < 0 ? r : r.slice(0, q)).trim(), k); if (q >= 0) inH = false; return;
          }
          // anche i blocchi PROPERTY_CLASS_HEADER passano dallo stesso lettore dell'intestazione
          if (/^PROPERTY_CLASS_HEADER\b.*\{/.test(s)) { inH = s.includes('}') ? false : 'prop'; return; }
          if (inH === 'prop') { if (s.includes('}')) inH = false; else if ((l.match(/:/g) || []).length !== 1) bad(`riga ${k + 1}: in PROPERTY_CLASS_HEADER ogni riga deve essere 'chiave:valore'`, true); return; }
          if (inH) {
            // il parser di Geo-IT3D smette di leggere alla riga che contiene '}': se c'è anche il nome, il nome si perde
            if (s.includes('}')) { inH = false; const r = s.slice(0, s.indexOf('}')).trim(); if (r && name(r, k)) bad(`riga ${k + 1}: il nome e la '}' sono sulla stessa riga, il nome non verrebbe letto`, true); return; }
            if (bodyLine(s)) { inH = false; bad(`riga ${k + 1}: manca la '}' che chiude l'intestazione`, true); }
            else {
              // ogni riga dell'intestazione viene divisa in chiave:valore, anche le righe vuote e i commenti
              if (s === '' || (s.startsWith('#') && !s.includes(':'))) { bad(`riga ${k + 1}: ${s ? 'commento' : 'riga vuota'} dentro l'intestazione`, true); return; }
              const isN = name(s, k), nc = (l.match(/:/g) || []).length;
              if (isN && /[:=].*:/.test(s)) bad(`riga ${k + 1}: il nome contiene ':' ('${s.slice(0, 40)}'), che lì non è ammesso`, false);
              else if (isN && l !== 'name:' + obj.name) bad(`riga ${k + 1}: '${s.slice(0, 40)}' va scritto 'name:${obj.name || 'ID'}', senza spazi, perché Geo-IT3D legge tutto come parte dell'ID`, !!obj.name || isDem);
              else if (!isN && nc !== 1) bad(`riga ${k + 1}: nell'intestazione ogni riga deve essere 'chiave:valore', con un solo ':' (ora è '${s.slice(0, 40)}')`, true);
              return;
            }
          }
          const ax = /^(ZPOSITIVE|AXIS_UNIT)\s+(.+)$/.exec(s); if (ax) { if (ax[1] === 'ZPOSITIVE') obj.z = ax[2].replace(/["']/g, '').trim(); else obj.u = ax[2].replace(/["',]/g, ' ').trim().split(/\s+/); return; }
          if (/^TFACE\b/.test(s)) obj.tface++;
          else if (/^P?ATOM\b/.test(s)) obj.atom++;
          else if (/^END$/.test(s)) obj.end = true;
        });
        const noHdr = objs.filter(o => !o.hdr), noName = objs.filter(o => o.hdr && !o.name);
        if (noHdr.length) { probs.push(`${PL(noHdr.length, 'un oggetto è senza', 'oggetti sono senza')} blocco 'HEADER { … }' (es. riga ${noHdr[0].line})`); if (isDem) fixable.push(1); }
        if (noName.length) { probs.push(`${PL(noName.length, "un oggetto non ha il nome nell'intestazione", "oggetti non hanno il nome nell'intestazione")} (es. quello che inizia alla riga ${noName[0].line})`); if (isDem) fixable.push(1); }
        // ATOM: il lettore di Geo-IT3D non le registra come vertici e si ferma sui triangoli che le usano
        const atoms = objs.reduce((a, o) => a + o.atom, 0);
        if (atoms) { probs.push(atoms === 1 ? "c'è una riga ATOM, che non sa interpretare" : `ci sono ${atoms} righe ATOM, che non sa interpretare`); fixable.push(1); }
        if (probs.length) add(s11, 'warn', n, probs.length === 1 ? `Geo-IT3D non riuscirebbe a leggere questo file: ${probs[0]}.` : `Geo-IT3D non riuscirebbe a leggere questo file, per ${probs.length} motivi:`, Object.assign(probs.length > 1 ? { more: probs.slice(0, 6).concat(probs.length > 6 ? [`e altri ${probs.length - 6}`] : []) } : {}, fixable.length === probs.length ? { fix: { tshdr: n, tsatom: atoms ? n : null } } : { how: "Correggi le righe indicate con un editor di testo, oppure esporta di nuovo il file. Un'intestazione corretta è: 'GOCAD TSurf 1', poi 'HEADER {', poi '" + (GOCAD[n] ? `name:${GOCAD[n].pfx}_0001_001` : 'name:dem') + "', poi '}', ognuno su una riga." }, BL));
        // linee guida §3.1: ZPOSITIVE può essere solo Elevation, AXIS_UNIT solo metri. Geo-IT3D non legge queste righe e prende i numeri come sono
        const REF = '§3.1, pag. 8', which = a => `${PL(a.length, 'un oggetto', 'oggetti')} (es. ${list(a.map(o => o.name || `riga ${o.line}`), 3)})`;
        const zBad = objs.filter(o => o.z && !/^elevation$/i.test(o.z)), uBad = objs.filter(o => o.u && (o.u.length !== 3 || o.u.some(v => v.toLowerCase() !== 'm')));
        if (zBad.length) add(s11, 'warn', n, `ZPOSITIVE è '${zBad[0].z}' in ${which(zBad)}, ma le linee guida ammettono solo 'Elevation'. Geo-IT3D non legge questa riga: se le Z sono davvero profondità positive verso il basso, il modello viene caricato capovolto.`, { extra: true, ref: REF, how: "Guarda le Z dei vertici. Se crescono verso il basso, esporta di nuovo con le Z positive verso l'alto (cambiare solo la parola non basta). Se sono già quote sul livello del mare, scrivi 'ZPOSITIVE Elevation'." });
        if (uBad.length) add(s11, 'warn', n, `AXIS_UNIT è '${uBad[0].u.join(' ')}' in ${which(uBad)}, ma le linee guida vogliono i metri per X, Y e Z. Geo-IT3D non legge questa riga e prende le coordinate come metri.`, { extra: true, ref: REF, how: "Se le coordinate sono in un'altra unità (piedi, chilometri) convertile ed esporta di nuovo. Se sono già in metri, scrivi 'AXIS_UNIT \"m\" \"m\" \"m\"'." });
        const noEnd = objs.filter(o => !o.end);
        if (noEnd.length) add(s11, 'warn', n, `${noEnd.length === 1 ? "Un oggetto non finisce con la riga 'END'" : `${noEnd.length} oggetti non finiscono con la riga 'END'`} (es. quello che inizia alla riga ${noEnd[0].line}): Geo-IT3D ${noEnd.length === 1 ? 'lo' : 'li'} scarterebbe senza avvisare.`, Object.assign({ how: "Dopo l'ultimo triangolo di ogni oggetto aggiungi una riga con scritto solo 'END'. Se mancano anche dei triangoli il file è stato tagliato: esportalo di nuovo." }, BL));
        const multi = objs.filter(o => o.tface > 1);
        if (multi.length) parts.push(`${multi.length === 1 ? 'un oggetto è diviso' : `${multi.length} oggetti sono divisi`} in più parti (blocchi TFACE): la vista 3D le mostra tutte, ma l'impronta sulla mappa, le quote minime e massime e le interrogazioni usano solo la prima`);
        if (n === 'dem.ts' && objs.length > 1) parts.push(`ci sono ${objs.length} oggetti: Geo-IT3D usa solo il primo come topografia`);
        if (parts.length) add(s11, 'warn', n, parts.join('; ') + '.', X);
        if (!probs.length && !parts.length && !noEnd.length && !zBad.length && !uBad.length) add(s11, 'ok', n, 'Intestazioni GOCAD leggibili da Geo-IT3D', X);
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
          if (u.length) add(s11, 'warn', n, `Colonna '${c}': ${PL(u.length, 'un codice è scritto', 'codici sono scritti')} in modo un po' diverso dalla codelist (${u.slice(0, 4).map(v => `'${v}' → '${m[v]}'`).join(', ')}${u.length > 4 ? ' e altri' : ''}). Il notebook lo accetta, ma Geo-IT3D vuole il codice esatto${must ? ': qui il caricamento si fermerebbe' : ' e lascerebbe il campo vuoto'}.`, Object.assign({ fix: { replace: [n, c, m] } }, must ? BL : { extra: true }));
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
        for (const [n, t] of [[na, ta], [nc, tc]]) { if (!t) continue; const miss = OPTIONAL[n].filter(c => !t.H.includes(c)); if (miss.length) add(s11, 'warn', n, `${miss.length === 1 ? 'Manca la colonna' : `Mancano ${miss.length} colonne:`} ${miss.map(c => `'${c}'`).join(', ')}. Geo-IT3D si fermerebbe leggendo i punti.`, Object.assign({ how: 'Aggiungi le colonne con i nomi scritti esattamente così nella prima riga.' }, BL)); }
        if (ta && tc && tc.H.includes('elm_number') && ta.H.includes('elm_number')) {
          const have = new Set(ta.rows.map(o => o.id + '|' + o.elm_number));
          const orphan = tc.rows.filter(o => !have.has(o.id + '|' + o.elm_number));
          if (orphan.length) add(s11, 'warn', nc, `${PL(orphan.length, 'Un punto di misura non ha', 'punti di misura non hanno')} i valori in ${na}: ${list(orphan.map(o => o.id + ' n. ' + o.elm_number))}. Geo-IT3D si fermerebbe.`, Object.assign({ how: `Aggiungi in ${na} una riga con lo stesso id e lo stesso elm_number, oppure togli il punto da questo file.`, ids: [...new Set(orphan.map(o => o.id))] }, BL));
          const badXYZ = tc.rows.filter(o => ['elm_longitude', 'elm_latitude', 'elm_depth'].some(c => !num(o[c] || '')));
          if (badXYZ.length) add(s11, 'warn', nc, `${PL(badXYZ.length, 'Un punto di misura ha', 'punti di misura hanno')} coordinate vuote o non numeriche (${badXYZ.length === 1 ? 'riga' : 'righe'} ${rowsTxt(badXYZ.map(o => o._line))}): Geo-IT3D si fermerebbe.`, Object.assign({ how: 'Compila elm_longitude, elm_latitude ed elm_depth con numeri, con il punto per i decimali.' }, BL));
          const unk = [...new Set(tc.rows.concat(ta.rows).map(o => o.id).filter(v => unt && !unt.has(v)))];
          if (unk.length) add(s11, 'warn', na, `ID di unità che non esistono in main_unit_attributes.csv: ${list(unk)}. Quei punti non verrebbero mostrati.`, X);
          if (!orphan.length && !badXYZ.length) add(s11, 'ok', nc, `${tc.rows.length} punti di misura leggibili`, X);
        }
      }
    }

    // a ogni problema il punto delle linee guida "Struttura della Banca Dati nazionale dei modelli geologici 3D"
    for (const s of R.sections) for (const i of s.items) if (i.level !== 'ok' && !i.ref) { const r = guideRef(s.id, i.file, i.msg, i.how); if (r) i.ref = r; }

    R.verdict = !R.need.every(r => byName[r]) || R.stats.err ? 'err' : (R.stats.warn ? 'warn' : 'ok');
    R.names = byName;
    return R;
  }

  /* ---------- correzioni automatiche ---------- */
  function fix(input, R) {
    const out = {}, log = [], sk = {}; // sk: file non letti perché troppo grandi, che passano oltre così come sono
    for (const f of input) { const b = base(f.path); if (b && !b.startsWith('.') && !/__MACOSX/.test(f.path) && !out[b]) { out[b] = f.bytes; if (f.skip) sk[b] = f; } }
    const all = R.sections.flatMap(s => s.items).filter(i => i.fix);
    for (const it of all) if (it.fix.rename) { const [a, b] = it.fix.rename; if (out[a] && !out[b]) { out[b] = out[a]; delete out[a]; if (sk[a]) { sk[b] = sk[a]; delete sk[a]; } log.push(`Rinomina '${a}' in '${b}'.`); } }
    const skipped = Object.entries(sk).map(([n, f]) => { delete out[n]; return Object.assign({}, f, { path: n }); });
    const enc = new TextEncoder();
    for (const n of Object.keys(out).filter(n => n.endsWith('.csv') || n.endsWith('.ts') || n.endsWith('.json'))) {
      if (isBig(n, out[n])) { const h = all.some(i => i.fix.tshdr === n), a = all.some(i => i.fix.tsatom === n), r = memo(out[n], 'fix' + h + a, () => fixBig(out[n], h, a, n)); if (r.ch.length) { out[n] = r.bytes; log.push(`${n}: ${r.ch.join(', ')}.`); } continue; }
      const d = decode(out[n]); let t = d.text; const ch = [];
      if (!d.utf8) ch.push('converte in UTF-8'); if (d.bom) ch.push('toglie il BOM');
      if (/\r\n?/.test(t)) { t = t.replace(/\r\n?/g, '\n'); ch.push('mette la fine riga LF'); }
      if (n.endsWith('.csv')) {
        const sepFix = all.find(i => i.fix.sep && i.fix.sep[0] === n);
        if (sepFix) { const p = parseCSV(t, sepFix.fix.sep[1]); t = p.rows.map(r => r.map(v => /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v).join(',')).join('\n') + '\n'; ch.push('usa la virgola come separatore'); }
        const hd = all.find(i => i.fix.hdr && i.fix.hdr[0] === n);
        if (hd) { const [rows, did] = applyHeader(n, parseCSV(t, ',').rows, hd.fix.hdr[1]); if (did.length) t = rows.map(r => r.map(v => /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v).join(',')).join('\n') + '\n'; if (did.length) ch.push('intestazione: ' + did.join(', ')); }
        const fu = all.filter(i => i.fix.fillUom && i.fix.fillUom[0] === n);
        if (fu.length) { const p = parseCSV(t, ','), H = p.rows[0]; fu.forEach(i => { const k = H.indexOf(i.fix.fillUom[1]); p.rows.slice(1).forEach(r => { if (r.length > k && !(r[k] || '').trim()) r[k] = i.fix.fillUom[2]; }); }); t = p.rows.map(r => r.join(',')).join('\n') + '\n'; ch.push('scrive le unità di misura nelle colonne vuote'); }
        const rp = all.filter(i => i.fix.replace && i.fix.replace[0] === n);
        if (rp.length) { const p = parseCSV(t, ','), H = p.rows[0]; rp.forEach(i => { const k = H.indexOf(i.fix.replace[1]), m = i.fix.replace[2]; p.rows.slice(1).forEach(r => { if (r[k] in m) r[k] = m[r[k]]; }); ch.push(Object.entries(m).map(([a, b]) => `${i.fix.replace[1]} '${a}' → ${b === '' ? 'cella vuota' : `'${b}'`}`).join(', ')); }); t = p.rows.map(r => r.map(v => /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v).join(',')).join('\n') + '\n'; }
        const dec = all.find(i => i.fix.decimals && i.fix.decimals[0] === n);
        if (dec) { const p = parseCSV(t, ','), H = p.rows[0]; const ks = dec.fix.decimals[1].map(c => H.indexOf(c)); p.rows.slice(1).forEach(r => ks.forEach(k => { if (/^[+-]?\d+$/.test((r[k] || '').trim())) r[k] = r[k].trim() + '.0'; })); t = p.rows.map(r => r.join(',')).join('\n') + '\n'; ch.push('scrive i rigetti con il decimale'); }
        // celle singole (es. colore della faglia dal tipo): [file, colonna, [[riga, valore], …]]
        const cl = all.filter(i => i.fix.cells && i.fix.cells[0] === n);
        if (cl.length) { const p = parseCSV(t, ','), H = p.rows[0]; cl.forEach(i => { const k = H.indexOf(i.fix.cells[1]), at = new Map(i.fix.cells[2]); let c = 0; p.rows.forEach((r, j) => { if (j && k >= 0 && at.has(p.lines[j]) && r.length > k) { r[k] = at.get(p.lines[j]); c++; } }); if (c) ch.push(`corregge ${i.fix.cells[1]} in ${c} ${c === 1 ? 'riga' : 'righe'}`); }); t = p.rows.map(r => r.map(v => /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v).join(',')).join('\n') + '\n'; }
        // virgolette inutili: Geo-IT3D le leggerebbe come parte del valore
        if (all.some(i => i.fix.unquote === n) && t.includes('"')) { const p = parseCSV(t, ','); if (!p.rows.some(r => r.some(v => /[,\n"]/.test(v)))) { t = p.rows.map(r => r.join(',')).join('\n') + '\n'; ch.push('toglie le virgolette'); } }
      }
      if (n.endsWith('.ts') && all.some(i => i.fix.tshdr === n)) { const f = headerFixer(n); t = t.split('\n').map(f.line).filter(l => l !== null).join('\n'); if (f.n()) ch.push(`sistema le intestazioni GOCAD (${f.n()})`); }
      if (n.endsWith('.ts') && all.some(i => i.fix.tsatom === n)) { const f = atomFixer(); t = t.split('\n').map(f.line).join('\n'); if (f.n()) ch.push(`trasforma ${f.n()} righe ATOM in VRTX`); }
      if (n === 'descriptor.json') { const js = all.filter(i => i.fix.json); if (js.length) { try { const j = JSON.parse(t.replace(/^\ufeff/, '')); js.forEach(i => { j[i.fix.json[0]] = i.fix.json[1]; ch.push(`${i.fix.json[0]} = ${JSON.stringify(i.fix.json[1])}`); }); t = JSON.stringify(j, null, 2) + '\n'; } catch (e) { } } }
      if (ch.length) { out[n] = enc.encode(t); log.push(`${n}: ${ch.join(', ')}.`); }
    }
    if (all.some(i => i.fix.zipRoot)) log.push('Sposta i file nella radice dello ZIP, dove li cerca Geo-IT3D.');
    return { files: out, log, skipped };
  }
  // il registro descrive le correzioni al presente, perché si mostra prima di applicarle; una volta applicate si legge al passato
  const PAST = [[/^Rinomina /, 'Rinominato '], [/^Sposta i file /, 'Spostati i file '], [/\bconverte in UTF-8/, 'convertito in UTF-8'], [/\btoglie il BOM/, 'tolto il BOM'], [/\bmette la fine riga LF/, 'messa la fine riga LF'],
    [/\bmette le colonne/, 'messe le colonne'], [/\btoglie una colonna/, 'tolta una colonna'], [/\btoglie (\d+ colonne|le virgolette)/, 'tolte $1'], [/\baggiunge la colonna/, 'aggiunta la colonna'], [/\baggiunge le colonne/, 'aggiunte le colonne'],
    [/\bsistema le intestazioni/, 'sistemate le intestazioni'], [/\btrasforma (\d+ righe ATOM)/, 'trasformate $1'], [/\busa la virgola come/, 'usata la virgola come'], [/\bscrive le unità/, 'scritte le unità'], [/\bscrive i rigetti/, 'scritti i rigetti'], [/\bcorregge (\w+) in (\d)/g, 'corretto $1 in $2']];
  const past = l => PAST.reduce((s, [a, b]) => s.replace(a, b), l);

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
    o['descriptor.json'] = JSON.stringify({ code: 'XXXX', name: '', description: {}, author: '', source: '', doi: '', license: '', creation_datetime: '2025-01-01T00:00:00Z', publication_datetime: '2025-01-01T00:00:00Z', meta_url: null }, null, 2) + '\n';
    return o;
  }

  const API = { BIG: 32e6, validate, fix, past, report, templates, parseTS, parseCSV, decode, base, lev, REQUIRED, MAYBE, OPTIONAL, CSV, CODES, BOOL, IDS, DESCRIPTOR };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.GeoCheck = API;
})(typeof self !== 'undefined' ? self : this);
