{
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2400); };
const G = window.GeoCheck;
let D = null, state = null, filter = 'all', dl = null;

/* ---------- link esterni in una nuova scheda ---------- */
const ext = a => { if (/^https?:$/.test(a.protocol) && a.hostname && a.hostname !== location.hostname) { a.target = '_blank'; a.rel = 'noopener noreferrer'; } };
document.querySelectorAll('a[href]').forEach(ext);
document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href]'); if (a) ext(a); }, true);

/* ---------- barra di avanzamento ---------- */
// aspetta che il browser disegni: serve per aggiornare la barra prima dei passaggi lunghi e sincroni
const frame = () => new Promise(r => { let done = false; const go = () => { if (!done) { done = true; r(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 80); });
const prog = {
  el: $('#prog'), now: 0,
  show(host) { clearTimeout(this.h); if (host && this.el.parentNode !== host) host.appendChild(this.el); this.el.hidden = false; this.set(0, 'Preparazione…'); },
  set(p, txt) {
    this.now = p = Math.max(0, Math.min(100, p));
    this.el.querySelector('i').style.width = p + '%'; this.el.setAttribute('aria-valuenow', Math.round(p));
    if (txt !== undefined) { this.el.querySelector('span').textContent = txt; this.el.setAttribute('aria-valuetext', txt); }
  },
  hide() { clearTimeout(this.h); this.h = setTimeout(() => { this.el.hidden = true; }, 900); }
};
const fmtMB = n => (n / 1048576).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + ' MB';
const size = n => n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' kB' : n < 1e9 ? fmtMB(n) : (n / 1e9).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + ' GB';

/* ---------- download: capability della pagina o link classico ---------- */
(async () => { try { if (window.claude && window.claude.use) dl = await window.claude.use('downloads'); } catch (e) { dl = null; } })();
async function save(name, data) {
  if (dl) {
    try { await dl.save({ filename: name, data }); toast('File salvato: ' + name); }
    catch (e) { toast(e && e.code === 'declined' ? 'Download annullato' : 'Download non disponibile qui'); }
    return;
  }
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
const copy = t => navigator.clipboard ? navigator.clipboard.writeText(t).then(() => toast('Log copiato'), () => toast('Copia non riuscita')) : toast('Copia non disponibile');

/* ---------- caricamento dati di riferimento ---------- */
// window.GEO_DOMAINS arriva da data/domains.js, così la pagina funziona anche aperta con doppio clic (file://)
const ready = (window.GEO_DOMAINS ? Promise.resolve(window.GEO_DOMAINS) : Promise.reject(new Error('domains.js mancante')))
  .then(j => { D = j; D.carg = window.GEO_CARG || null; D.gloss = window.GEO_GLOSS || null; initCodes(); return j; })
  .catch(() => { toast('Non riesco a caricare le codelist: ricarica la pagina.'); });

/* ---------- lettura file ---------- */
async function readEntries(entries) {
  const out = [];
  const walk = (entry, path) => new Promise(res => {
    if (entry.isFile) entry.file(f => { f.relPath = path + f.name; out.push(f); res(); }, () => res());
    else if (entry.isDirectory) { const r = entry.createReader(), all = []; const next = () => r.readEntries(es => { if (!es.length) Promise.all(all.map(e => walk(e, path + entry.name + '/'))).then(res); else { all.push(...es); next(); } }, () => res()); next(); }
    else res();
  });
  await Promise.all(entries.map(e => walk(e, '')));
  return out;
}
const readBytes = (f, on) => new Promise((res, rej) => {
  const r = new FileReader();
  r.onprogress = e => on(e.loaded); r.onload = () => res(new Uint8Array(r.result)); r.onerror = () => rej(r.error || new Error('lettura non riuscita: ' + f.name));
  r.readAsArrayBuffer(f);
});
// oltre questa dimensione un .ts non si può tenere in memoria: se ne legge solo l'inizio e la verifica spiega perché (skip)
const TOOBIG = 1.5e9, HEAD = 1 << 20;
const tooBig = (path, n) => /\.ts$/i.test(path) && n > TOOBIG;
const zipHead = e => new Promise((res, rej) => { // primi byte di un file nello ZIP, senza estrarlo tutto
  const s = e.internalStream('uint8array'), a = []; let n = 0, end = false;
  const fin = () => { if (end) return; end = true; const b = new Uint8Array(n); let k = 0; a.forEach(x => { b.set(x, k); k += x.length; }); res(b.slice(0, HEAD)); };
  s.on('data', d => { if (end) return; a.push(d); n += d.length; if (n >= HEAD) { s.pause(); fin(); } }).on('error', rej).on('end', fin).resume();
});
// lettura con avanzamento: 0-80% per i byte letti (0-55% se c'è uno ZIP, poi 55-80% per l'estrazione)
async function toInput(fileList) {
  const out = [], list = [...fileList], tot = list.reduce((s, f) => s + f.size, 0) || 1, hasZip = list.some(f => /\.zip$/i.test(f.name)), end = hasZip ? 55 : 80;
  let name = '', done = 0;
  for (const [k, f] of list.entries()) {
    const path = f.relPath || f.webkitRelativePath || f.name, lab = list.length > 1 ? `Lettura dei file: ${k + 1} di ${list.length}` : `Lettura di ${f.name}`;
    const small = async () => ({ path, bytes: new Uint8Array(await f.slice(0, HEAD).arrayBuffer()), skip: { size: f.size } });
    if (tooBig(f.name, f.size)) { out.push(await small()); done += f.size; if (!name && path.includes('/')) name = path.split('/')[0]; continue; }
    let bytes; try { bytes = await readBytes(f, l => prog.set((done + l) / tot * end, `${lab} · ${fmtMB(done + l)} di ${fmtMB(tot)}`)); } catch (e) {
      if (/\.ts$/i.test(f.name) && f.size > 3e8) { out.push(await small()); done += f.size; continue; }
      throw f.size > TOOBIG ? new Error(`${f.name} è troppo grande (${size(f.size)}) per essere aperto nel browser. Estrai lo ZIP e carica la cartella.`) : e;
    }
    done += f.size; prog.set(done / tot * end);
    if (/\.zip$/i.test(f.name)) {
      if (!window.JSZip) { toast('Lettura ZIP non disponibile: carica i file singoli.'); continue; }
      prog.set(end, `Apertura di ${f.name}…`); await frame();
      const z = await JSZip.loadAsync(bytes); name = name || f.name.replace(/\.zip$/i, '');
      const ents = Object.values(z.files).filter(e => !e.dir);
      for (const [i, e] of ents.entries()) {
        prog.set(end + i / ents.length * (80 - end), `Estrazione dallo ZIP: ${i + 1} di ${ents.length} · ${G.base(e.name)}`);
        const sz = e._data && e._data.uncompressedSize >>> 0; // >>> 0: JSZip legge come negative le dimensioni oltre 2 GB
        if (tooBig(e.name, sz)) { out.push({ path: e.name, bytes: await zipHead(e), zip: f.name, skip: { size: sz } }); continue; }
        try { out.push({ path: e.name, bytes: await e.async('uint8array'), zip: f.name }); } catch (x) { if (!/\.ts$/i.test(e.name) || sz < 3e8) throw x; out.push({ path: e.name, bytes: await zipHead(e), zip: f.name, skip: { size: sz } }); }
      }
    } else { out.push({ path, bytes }); if (!name && path.includes('/')) name = path.split('/')[0]; }
  }
  return { files: out, name: name || 'pacchetto' };
}
const busy = on => { $('#drop').classList.toggle('loading', on); document.querySelectorAll('#drop button, #pkg button, #pkg select').forEach(b => { b.disabled = on; }); };
async function run(input, name, opt = {}) {
  await ready; if (!D) { prog.hide(); return; }
  busy(true);
  prog.set(Math.max(prog.now, 80), input.some(f => f.bytes.length > 3e8) ? 'Verifica delle regole: con un file così grande può volerci qualche decina di secondi…' : 'Verifica delle regole…'); await frame();
  try {
    let R, F;
    try { R = G.validate(input, D); F = G.fix(input, R); } catch (e) {
      // memoria esaurita: si rinuncia al .ts più pesante e si controlla il resto
      const b = input.filter(f => !f.skip && /\.ts$/i.test(f.path) && f.bytes.length > 3e8).sort((x, y) => y.bytes.length - x.bytes.length)[0];
      if (!b || !(e instanceof RangeError)) throw e;
      input = input.map(f => f === b ? Object.assign({}, f, { bytes: f.bytes.slice(0, HEAD), skip: { size: f.bytes.length } }) : f);
      R = G.validate(input, D); F = G.fix(input, R);
    }
    state = { input, name, R, F, date: new Date(), demo: !!opt.demo, applied: opt.keep && state ? state.applied : [], touched: !!opt.keep, fixed: !!opt.fixed, steps: opt.fixed && state ? state.steps : 0, fresh: opt.fixed && state ? state.fresh : [], draft: opt.keep && state ? state.draft : null, descOpen: !!(opt.keep && state && state.descOpen) };
    $('#demoNote').hidden = !opt.demo;
    filter = R.stats.err ? 'err' : 'all';
    render();
    $('#esito').hidden = false;
    prog.set(94, 'Preparazione dell\'anteprima 3D…'); await frame();
    try { build3d(); } catch (e) { console.warn(e); no3d(); }
    prog.set(100, opt.end || 'Fatto');
    if (!opt.demo) askDone();
    // se la guida è aperta prosegue da sola sull'esito e porta lei la pagina nel punto giusto
    if (!opt.keep && !(window.guidaEsito && window.guidaEsito(!!opt.demo))) $('#esito').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  } catch (e) { console.error(e); toast('Errore durante la verifica: ' + e.message); }
  busy(false); prog.hide();
}
// opt.add: i file si aggiungono al pacchetto già caricato (quelli con lo stesso nome vengono sostituiti); opt.as: nome da dare al file
async function pick(files, opt = {}) {
  if (!files.length) return;
  // pochi file sciolti con i nomi del pacchetto, mentre un modello è già caricato: sono versioni corrette, non un pacchetto nuovo
  if (!opt.add && state && !state.demo && files.length <= 5 && files.every(f => !/[\\/]/.test(f.relPath || f.webkitRelativePath || '') && (G.REQUIRED.includes(f.name) || G.OPTIONAL[f.name]))) opt = { add: true };
  prog.show(opt.add ? $('#pkgProg') : $('#drop')); busy(true);
  let r;
  try { r = await toInput(files); } catch (e) { console.error(e); toast('Errore durante la lettura: ' + e.message); busy(false); prog.hide(); return; }
  if (!r.files.length) { toast('Nessun file letto.'); busy(false); prog.hide(); return; }
  let input = r.files, name = r.name;
  if (opt.add && state) {
    if (opt.as && input.length === 1) input[0].path = opt.as;
    const nuovi = new Set(input.map(f => G.base(f.path)));
    input = state.input.filter(f => !nuovi.has(G.base(f.path))).concat(input); name = state.name;
    toast(opt.as ? `Aggiunto ${opt.as}: verifica ripetuta` : `${nuovi.size === 1 ? [...nuovi][0] + ' aggiornato' : nuovi.size + ' file aggiornati'}: verifica ripetuta`);
  }
  run(input, name, { keep: !!opt.add });
}
// sistemato un problema se ne possono scoprire altri (es. con il separatore giusto si leggono le colonne): si corregge e si
// ricontrolla finché resta qualcosa di automatico, così basta premere una volta
async function applyAll() {
  const before = manualKeys(state.R), done = [], list = F => Object.entries(F.files).map(([n, b]) => ({ path: n, bytes: b })).concat(F.skipped);
  prog.show($('#pkgProg')); busy(true); prog.set(10, `Applico ${state.F.log.length === 1 ? 'la correzione automatica' : `le ${state.F.log.length} correzioni automatiche`}…`); await frame();
  let F = state.F, input = list(F), steps = 0, R = state.R;
  for (; F.log.length && steps < 8; steps++) {
    const add = F.log.filter(l => !done.includes(l)); if (!add.length) break;
    done.push(...add); input = list(F);
    prog.set(Math.min(70, 25 + steps * 20), `Passaggio ${steps + 1}: ricontrollo il pacchetto corretto…`); await frame();
    R = G.validate(input, D);
    prog.set(prog.now + 10, `Passaggio ${steps + 1}: cerco altre correzioni automatiche…`); await frame(); F = G.fix(input, R);
  }
  const fresh = manualKeys(R).filter(k => !before.includes(k));
  state.applied = [...new Set(state.applied.concat(done))]; state.steps = steps; state.fresh = fresh;
  const n = done.length === 1 ? '1 correzione applicata' : `${done.length} correzioni applicate`;
  await run(input, state.name, { keep: true, demo: state.demo, fixed: true, end: `Fatto: ${n}` });
  toast(`${n}: ora puoi scaricare lo ZIP corretto`);
}
const manualKeys = R => R.sections.flatMap(s => s.items.filter(i => i.level !== 'ok' && !i.fix && (i.level === 'err' || i.block)).map(i => itemKey(s.id, i)));
const redo = (input, fixed) => { prog.show($('#pkgProg')); return run(input, state.name, { keep: true, demo: state.demo, fixed }); };
$('#inZip').addEventListener('change', e => { pick([...e.target.files]); e.target.value = ''; });
$('#inDir').addEventListener('change', e => { pick([...e.target.files]); e.target.value = ''; });
const DEMO = 'Esempio con errori voluti';
const showDemo = () => { prog.show($('#drop')); run(window.GeoExample.build(), DEMO, { demo: true }); };
// all'apertura la pagina chiede se mostrare l'esempio; dopo la risposta resta il pulsante «Prova con un esempio»
const askDone = () => { $('#askDemo').hidden = true; $('#demo').hidden = false; };
$('#demo').addEventListener('click', showDemo);
$('#askYes').addEventListener('click', () => { askDone(); showDemo(); });
$('#askNo').addEventListener('click', () => { askDone(); $('#inZip').click(); });
// trascinamento: si può rilasciare ovunque nella pagina (altrimenti il browser aprirebbe il file al posto della pagina)
async function dropped(dt) {
  // DataTransfer si svuota dopo l'evento: prima si prendono in modo sincrono voci e file
  const fl = [...(dt.files || [])], dirs = [], files = [];
  [...(dt.items || [])].forEach(it => {
    if (it.kind !== 'file') return;
    const en = it.webkitGetAsEntry ? it.webkitGetAsEntry() : null, f = it.getAsFile();
    if (en && en.isDirectory) dirs.push(en); else if (f) files.push(f);
  });
  if (dirs.length) files.push(...await readEntries(dirs));
  return files.length ? files : dirs.length ? [] : fl;
}
{
  const d = $('#drop'), isFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  let n = 0;
  document.addEventListener('dragenter', e => { if (!isFiles(e)) return; e.preventDefault(); n++; d.classList.add('over'); });
  document.addEventListener('dragover', e => { if (!isFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
  document.addEventListener('dragleave', e => { if (!isFiles(e)) return; if (--n <= 0) { n = 0; d.classList.remove('over'); } });
  document.addEventListener('drop', async e => {
    if (!isFiles(e)) return;
    e.preventDefault(); n = 0; d.classList.remove('over');
    if (d.classList.contains('loading')) { toast('Attendi la fine del caricamento in corso.'); return; }
    let files;
    try { files = await dropped(e.dataTransfer); } catch (err) { console.error(err); files = []; }
    if (!files.length) { toast('Non riesco a leggere i file trascinati: usa «Carica il modello» o «scegli la cartella».'); return; }
    pick(files);
  });
}

/* ---------- esito ---------- */
const SEC_SHORT = { file: 'Presente', codifica: 'Codifica', struttura: 'Struttura', numeri: 'Numeri', booleani: 'Vero/falso', id: 'ID', codici: 'Codici', gocad: 'GOCAD', descriptor: 'Metadati', carg: 'Colori', geoit3d: 'Geo-IT3D' };
const ICON = { ok: '✓', warn: '!', err: '✕' };
// riferimenti alle linee guida ISPRA ed esempi giusto/sbagliato, mostrati chiusi in fondo a ogni gruppo di controlli
const REF = {
  file: ['§4.1 e §4.3', 'faults.ts, main_fault_attributes.csv', 'Faults.TS, faglie.ts, main_fault_attributes (1).csv'],
  codifica: ['§3.2', 'CSV UTF-8, fine riga LF', 'CSV salvato da Excel per Windows (BOM, CRLF)'],
  struttura: ['§3.2, Tabella 12', 'id,code_model,name_fault,…', 'id;code_model;name_fault;… (punto e virgola)'],
  numeri: ['§3.2', 'mean_dip 45 deg · net_slip 120.0 mm', 'mean_dip 45.5 · net_slip_uom millimetri'],
  booleani: ['§3.2', 'TRUE, FALSE, ND', 'sì, 1, vero'],
  id: ['§3.4, Tabella 12', 'FLT_0001_001, SRF_0002_001, UNT_0003_001', 'FLT_1_1, F0001, srf_0001_001'],
  codici: ['§3.2, Tabelle 1–9', 'FAULT_N, PLI1, M003, SI-CL0100', 'normal fault, Pliocene, m003'],
  gocad: ['§3.1', 'GOCAD TSurf 1\nHEADER {\nname:FLT_0001_001\n}\nTFACE\nVRTX 1 350000.0 4650000.0 -120.5\nVRTX 2 350100.0 4650000.0 -118.0\nVRTX 3 350000.0 4650100.0 -121.3\nTRGL 1 2 3\nEND', 'GOCAD TSurf 1\nHEADER {\nname: FLT_0001_001   ← spazio prima del nome\n}\nTFACE\nVRTX 1 350000,0 4650000,0 -120,5   ← virgola al posto del punto\nATOM 2 1   ← riga ATOM\nTRGL 1 2 9   ← il vertice 9 non esiste\n            ← manca END'],
  descriptor: ['§4.1.1', '"creation_datetime": "2025-06-30T00:00:00Z", "meta_url": null', '"creation_datetime": "30/06/2025", "meta_url": ""'],
  carg: ['§3.2, Tabelle 2 e 5', 'FAULT_N → 100 (rosso) · PLI1 → 18 con color_tone 100', 'FAULT_N → 800 (blu) · color_tone 1'],
  geoit3d: ['§4.1', 'ZIP con i file nella radice', 'ZIP con dentro una cartella']
};
const FMT_URL = 'https://progetto-carg.isprambiente.it/modelli3D/download/utilities/format_tabelle_geomod3D.zip';
// dove prendere la struttura originale delle tabelle: il formato ufficiale (online) o il CSV vuoto creato qui (anche offline)
const fmtHTML = files => `<a href="${FMT_URL}" target="_blank" rel="noopener" data-tip="Pacchetto ufficiale ISPRA (26 MB). Le tabelle da compilare sono in tabelle_attributes_v1.2.xlsx, una per foglio.">Scarica le tabelle del format (.zip)</a> oppure solo la tabella vuota: ${files.map(f => `<button class="lnk" type="button" data-fmt="${esc(f)}">${esc(f)}</button>`).join(', ')}`;
const LG_URL = 'https://doi.org/10.15161/oar.it/vyn6s-4ra91';
const OBJ_RE =/\b(?:FLT|SRF|UNT)_\d{4}_\d{3}\b/g;
let view = 'sec';
function render() {
  const { R, F, name } = state, st = R.stats, all = R.sections.flatMap(s => s.items);
  const nBlock = all.filter(i => i.block && i.level !== 'ok').length;
  const V = { ok: ['Pronto per Geo-IT3D', 'Nessun errore e nessun avviso.', 'var(--ok)'], warn: ['Pronto, con avvisi', 'Nessun errore: gli avvisi sono ammessi, ma vale la pena leggerli.', 'var(--warn)'], err: [`${st.err} ${st.err === 1 ? 'errore' : 'errori'} da correggere`, '', 'var(--err)'] }[R.verdict];
  const nFix = all.filter(i => i.fix && i.level !== 'ok').length;
  // nel verdetto si contano solo gli errori, così la somma torna con il numero scritto sopra
  const nAuto = all.filter(i => i.fix && i.level === 'err').length, nMan = R.stats.err - nAuto;
  // da fare a mano: errori e blocchi di Geo-IT3D senza correzione automatica
  const manualItems = all.filter(i => i.level !== 'ok' && !i.fix && (i.level === 'err' || i.block));
  const warnLeft = all.filter(i => i.level === 'warn' && !i.fix && !i.block).length;
  if (R.verdict === 'err') V[1] = nAuto && nMan ? `${nAuto} ${nAuto === 1 ? 'si corregge' : 'si correggono'} in automatico, ${nMan} ${nMan === 1 ? 'va corretto' : 'vanno corretti'} a mano.` : nFix ? `${nFix === 1 ? 'Si corregge' : 'Si correggono tutti'} in automatico: applica le correzioni.` : manualItems.length === 1 ? 'Va corretto a mano: qui sotto trovi cosa fare.' : 'Vanno corretti a mano: qui sotto trovi cosa fare per ciascuno.';
  else if (nBlock) { V[0] = 'Conforme al notebook, ma Geo-IT3D non lo caricherebbe'; V[1] = `${nBlock} ${nBlock === 1 ? 'problema blocca' : 'problemi bloccano'} il caricamento nel visualizzatore: li trovi in "Caricamento in Geo-IT3D".`; V[2] = 'var(--warn)'; }
  if (R.skipped.length && R.verdict !== 'err') { V[0] = 'Controllo incompleto'; V[1] = `${R.skipped.join(', ')}: file troppo grande, non controllato.${nBlock > R.skipped.length ? ' Ci sono anche altri problemi da risolvere prima del caricamento in Geo-IT3D.' : ' Negli altri file non ci sono errori.'}`; V[2] = 'var(--warn)'; }
  $('#vhead').style.setProperty('--c', V[2]);
  $('#vhead').innerHTML = `<p class="mute">${esc(name)} · ${state.input.length} file letti</p><h2>${esc(V[0])}</h2><p>${esc(V[1])}</p>`;
  const C = [['err', 'Errori', st.err, 'var(--err)', 'var(--errb)'], ['warn', 'Avvisi', st.warn, 'var(--warn)', 'var(--warnb)'], ['ok', 'Superate', st.ok, 'var(--ok)', 'var(--okb)']];
  $('#counts').innerHTML = C.map(c => `<button type="button" data-goto="${c[0]}" ${c[2] ? '' : 'disabled'} title="${c[2] ? 'Vai all\'elenco dei controlli, filtrato' : ''}" style="--c:${c[3]};--b:${c[4]}"><b>${c[2]}</b>${c[1]}</button>`).join('');
  const dl = dlState(F, manualItems.length, R.verdict !== 'err' && !nBlock);
  $('#plan').innerHTML = planHTML(F, manualItems, warnLeft, nBlock, dl);
  // passi: carica → correggi → scarica
  const manual = manualItems.length;
  const s2 = R.verdict === 'err' || nBlock ? (F.log.length ? `${nFix} correzioni automatiche${manual ? `, ${manual} da fare a mano` : ''}` : `${manual} ${manual === 1 ? 'correzione' : 'correzioni'} da fare a mano`) : 'Niente da correggere';
  const ready = R.verdict !== 'err' && !nBlock;
  $('#stepper').innerHTML = [
    ['done', 'Carica', `${state.input.length} file letti`],
    [ready ? 'done' : 'now', 'Correggi', s2],
    [ready ? 'now' : 'todo', 'Scarica', ready ? 'Il pacchetto si può caricare in Geo-IT3D' : dl.on ? 'ZIP corretto disponibile, ma non ancora da consegnare' : 'Dopo le correzioni']
  ].map((s, k) => `<li class="${s[0]}"><b>${k + 1}</b><span><strong>${k === 2 && dl.on ? '<button class="lnk" type="button" data-dlfix>Scarica lo ZIP</button>' : s[1]}</strong>${esc(s[2])}</span></li>`).join('');
  // matrice
  const cols = Object.keys(SEC_SHORT);
  $('#matrix').innerHTML = `<table><thead><tr><th>File</th>${cols.map(c => `<th>${SEC_SHORT[c]}</th>`).join('')}</tr></thead><tbody>${G.REQUIRED.filter(f => !R.absent.includes(f) || R.files[f]).map(f => `<tr><td>${esc(f)}</td>${cols.map(c => { const v = R.files[f] && R.files[f][c]; return `<td>${v ? `<a href="#s-${c}" data-open="${c}" aria-label="${SEC_SHORT[c]}: ${v === 'ok' ? 'superata' : v === 'warn' ? 'avvisi' : 'errori'}"><span class="dot ${v}">${ICON[v]}</span></a>` : '<span class="dot na">·</span>'}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`;
  syncLista(manualItems); renderLista();
  renderPkg();
  renderSecs();
}

// lo ZIP corretto si scarica solo dopo aver applicato le correzioni automatiche (o altre modifiche fatte qui)
function dlState(F, manual, ready) {
  if (F.log.length && !state.fixed) return { on: false, tip: 'Prima applica le correzioni automatiche: il pulsante si attiva subito dopo.' };
  if (ready) return { on: true, tip: 'Scarica i file nella radice di uno ZIP, pronti per Geo-IT3D.' };
  if (!state.touched) return { on: false, tip: 'Qui non è stato modificato niente: lo ZIP sarebbe uguale ai tuoi file.' };
  return { on: true, tip: `Scarica il pacchetto con le modifiche fatte finora. ${manual === 1 ? 'Resta 1 problema' : `Restano ${manual} problemi`} da correggere a mano.` };
}
// "Cosa fare adesso": correzioni automatiche, ZIP corretto, correzioni a mano e nuovo controllo
function planHTML(F, manualItems, warnLeft, nBlock, dl) {
  const ap = state.applied.filter(l => !F.log.includes(l)), out = [], short = s => s.length > 170 ? s.slice(0, 165).replace(/\s\S*$/, '') + '…' : s;
  const list = (a, n = 6) => `<ul>${a.slice(0, n).join('')}</ul>${a.length > n ? `<p>e altre ${a.length - n}.</p>` : ''}`;
  const ready = !manualItems.length && !F.log.length;
  // file troppo grandi: in cima, perché il filtro sugli errori nasconderebbe l'avviso nell'elenco
  for (const i of state.R.sections.flatMap(s => s.items).filter(i => i.skip)) out.push(`<section style="--c:var(--warn)"><h4>${esc(i.file)} non è stato caricato</h4><p>${esc(i.msg)} Gli altri file sono stati controllati normalmente.</p><ul>${i.more.map(m => `<li>${esc(m)}</li>`).join('')}</ul><p style="margin-top:10px"><b>Cosa fare:</b> ${esc(i.how)}</p><button class="btn" type="button" data-add="${esc(i.file)}">Ricarica ${esc(i.file)} più leggero</button></section>`);
  // nomi dei .ts e id dei CSV senza niente in comune: gli attributi non si collegano a nessuna geometria
  const noLink = state.R.sections.flatMap(s => s.items).filter(i => i.nolink);
  if (noLink.length) out.push(`<section style="--c:var(--warn)"><h4>Geometrie e attributi non corrispondono</h4><ul>${noLink.map(i => `<li><b>${esc(i.file)}</b>: ${esc(i.msg)}</li>`).join('')}</ul><p style="margin-top:10px">Le righe nei CSV ci sono, ma senza lo stesso nome non si sa a quale geometria appartengono. Per questo il loro colore non si conosce e nell'anteprima 3D sono tratteggiate in grigio.</p><p><b>Cosa fare:</b> nei file .ts scrivi dopo <code>name:</code> l'id della riga corrispondente del CSV.</p></section>`);
  const badCol = state.R.sections.flatMap(s => s.items).filter(i => i.badcol);
  if (badCol.length) out.push(`<section style="--c:var(--warn)"><h4>I colori non sono quelli dei modelli 3D</h4><ul>${badCol.map(i => `<li><b>${esc(i.file)}</b>: ${esc(i.msg.replace(/:$/, '.'))} ${esc(i.how)}</li>`).join('')}</ul><p style="margin-top:10px">Finché il colore non è valido, nell'anteprima 3D queste geometrie sono tratteggiate in grigio.</p></section>`);
  if (F.log.length) out.push(`<section style="--c:var(--accent)"><h4>${state.applied.length ? 'Ci sono altre correzioni automatiche' : 'Si corregge in automatico'}</h4><p>${state.applied.length ? 'Sono emerse dopo le ultime modifiche e non sono ancora applicate. ' : ''}Correzioni sicure, che non cambiano il significato dei dati: formato dei file, intestazioni dei CSV, codici scritti in modo diverso dalla codelist, unità di misura, intestazioni GOCAD.${state.applied.length ? '' : ' Se dopo queste ne emergono altre, vengono applicate anche quelle.'}</p>${list(F.log.map(l => `<li>${esc(l)}</li>`))}<button class="btn main" type="button" id="applyFix" data-tip="Corregge la copia caricata qui e ripete la verifica. I tuoi file originali non cambiano.">${state.applied.length ? 'Applica anche queste e ricontrolla' : 'Applica le correzioni e ricontrolla'}</button></section>`);
  if (ap.length) out.push(`<section style="--c:var(--ok)"><h4><b>${ap.length}</b>Già corretto in automatico</h4>${state.steps > 1 ? `<p>Sistemati i primi problemi ne sono emersi altri: li ho corretti tutti, in ${state.steps} passaggi.</p>` : ''}<details><summary>Mostra le correzioni</summary>${list(ap.map(l => `<li>${esc(G.past(l))}</li>`), 99)}</details></section>`);
  out.push(`<section style="--c:var(${dl.on ? '--ok' : '--line'})"><h4>${ready ? (nBlock ? 'Quasi pronto' : 'Pronto per la consegna') : 'Scarica lo ZIP corretto'}</h4><p>${ready ? `Nessun errore da correggere. ${warnLeft ? `${warnLeft === 1 ? 'Resta 1 avviso: non impedisce' : `Restano ${warnLeft} avvisi: non impediscono`} la consegna, ma ${warnLeft === 1 ? 'leggilo' : 'leggili'}. <button class="lnk" type="button" data-goto="warn">Vedi gli avvisi</button>` : ''} Lo ZIP ha i file nella radice, come li vuole Geo-IT3D.`
    : dl.on ? `Le modifiche fatte qui non toccano i tuoi file originali: scarica lo ZIP per non perderle. ${manualItems.length === 1 ? 'Resta 1 problema' : `Restano ${manualItems.length} problemi`} da correggere a mano, quindi non è ancora da consegnare.` : esc(dl.tip)}${F.skipped.length ? ` <b>${esc(F.skipped.map(f => f.path).join(', '))} non ${F.skipped.length === 1 ? 'sarà' : 'saranno'} nello ZIP</b>, perché ${F.skipped.length === 1 ? 'è troppo grande: prima ricaricane qui una versione' : 'sono troppo grandi: prima ricaricane qui versioni'} più ${F.skipped.length === 1 ? 'leggera' : 'leggere'}.` : ''}</p><button class="btn${dl.on ? ' main' : ''}" type="button" id="dlFix" data-tip="${esc(dl.tip)}" ${dl.on ? '' : 'aria-disabled="true"'}>${ready ? 'Scarica lo ZIP pronto per Geo-IT3D' : 'Scarica lo ZIP corretto'}</button></section>`);
  if (manualItems.length) {
    const picker = manualItems.some(i => i.bad), fmt = [...new Set(manualItems.filter(i => i.fmt).map(i => i.file))];
    // i problemi emersi solo dopo le correzioni automatiche vanno in cima, segnati come nuovi
    const isNew = new Set(state.R.sections.flatMap(s => s.items.filter(i => manualItems.includes(i) && state.fresh.includes(itemKey(s.id, i))))), sorted = [...isNew, ...manualItems.filter(i => !isNew.has(i))];
    out.push(`<section style="--c:var(--err)"><h4><b>${manualItems.length}</b>Da correggere a mano</h4><p>Richiedono una tua decisione: un codice da scegliere, un oggetto da aggiungere o rinominare, un valore che solo tu conosci.${picker ? ' Per i codici non validi puoi scegliere quello giusto anche qui, nella sezione Codici.' : ''}</p>${fmt.length ? `<p><b>${fmt.length === 1 ? `In ${esc(fmt[0])} le colonne non sono quelle del format` : `In ${fmt.length} tabelle le colonne non sono quelle del format`}:</b> probabilmente la struttura originale è stata modificata. Riparti da quella e copia i tuoi valori nelle colonne giuste. ${fmtHTML(fmt)}</p>` : ''}${state.fresh.length ? `<p><b>${state.fresh.length === 1 ? 'Un problema è emerso' : `${state.fresh.length} problemi sono emersi`} solo adesso:</b> prima non si ${state.fresh.length === 1 ? 'poteva' : 'potevano'} vedere, perché ${state.fresh.length === 1 ? 'era nascosto' : 'erano nascosti'} da quelli appena corretti.</p>` : ''}${list(sorted.map(i => `<li>${isNew.has(i) ? '<span class="st warn" style="margin-right:6px">nuovo</span>' : ''}${i.file ? `<b>${esc(i.file)}</b>: ` : ''}${esc(short(i.msg))}</li>`), 5)}<button class="lnk" type="button" data-goto="err">Vedi come correggerli, spuntali e prendi note</button>${manualItems.some(i => i.file === 'descriptor.json') ? ` · <button class="lnk" type="button" data-descgo>${state.R.descriptor ? 'Correggi' : 'Compila'} descriptor.json qui nella pagina</button>` : ''}
      <p style="margin-top:10px">${dl.on ? 'Parti dai file dello ZIP corretto, che contengono già le correzioni automatiche. ' : ''}Quando hai finito ricarica qui solo i file che hai cambiato, anche uno alla volta, oppure trascinali nella pagina: la verifica riparte da sola.</p><button class="btn" type="button" id="reUp" data-tip="Ripete la verifica con i file che hai corretto a mano. I file singoli sostituiscono quelli con lo stesso nome; uno ZIP sostituisce tutto il pacchetto.">Ricarica i file corretti e ricontrolla</button></section>`);
  }
  if (warnLeft && !ready) out.push(`<p class="mute" style="font-size:14px;margin:0">${warnLeft} ${warnLeft === 1 ? 'avviso da leggere: non impedisce' : 'avvisi da leggere: non impediscono'} la consegna. <button class="lnk" type="button" data-goto="warn">Vedi gli avvisi</button></p>`);
  return out.join('');
}
// spiegazione dei pulsanti al passaggio del mouse o con il fuoco da tastiera (attributo data-tip)
{
  const t = document.createElement('div'); t.id = 'btip'; t.setAttribute('role', 'tooltip'); t.hidden = true; document.body.appendChild(t);
  let cur = null;
  const hide = () => { if (cur) cur.removeAttribute('aria-describedby'); cur = null; t.hidden = true; };
  const show = b => {
    if (b === cur) return; hide(); cur = b; t.textContent = b.dataset.tip; t.hidden = false; b.setAttribute('aria-describedby', 'btip');
    const r = b.getBoundingClientRect(), h = t.offsetHeight, w = t.offsetWidth;
    // a sinistra del pulsante se c'è posto, altrimenti sopra o sotto
    const lato = r.left - w - 24 > 8;
    t.style.left = (lato ? r.left - w - 24 : Math.max(8, Math.min(innerWidth - w - 8, r.left))) + 'px';
    t.style.top = (lato ? r.top + (r.height - h) / 2 : r.top - h - 8 > 80 ? r.top - h - 8 : r.bottom + 8) + 'px';
  };
  document.addEventListener('mouseover', e => { const b = e.target.closest && e.target.closest('[data-tip]'); if (b) show(b); else hide(); });
  document.addEventListener('focusin', e => { const b = e.target.closest('[data-tip]'); if (b && b.matches(':focus-visible')) show(b); else hide(); });
  document.addEventListener('focusout', hide); document.addEventListener('click', hide);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
  addEventListener('scroll', hide, { passive: true });
}

/* ---------- lista delle correzioni, con note ---------- */
// Spunte e note si scrivono sotto ogni problema; il riepilogo raccoglie da solo gli errori da correggere a mano e gli avvisi
// con una nota o una spunta. A ogni nuova verifica i problemi spariti risultano risolti. Nel browser si salvano solo le voci con una nota o spuntate (mai quelle dell'esempio).
const LISTA = { name: null, m: new Map(), run: 0, open: false };
const listKey = () => 'gi3d-lista:' + LISTA.name;
const pkgKey = n => slug(String(n).replace(/\.zip$/i, '').replace(/(_(corretto|geoit3d)|\s*\(\d+\))+$/i, ''));
// chiave stabile anche se cambiano conteggi e numeri di riga: restano gli ID e le parole fra virgolette dei messaggi su una riga sola
function itemKey(sid, i) {
  // la spiegazione è fissa per ogni tipo di problema: con l'oggetto (o la parola non ammessa) identifica la voce
  // nei CSV conta la colonna e, se il messaggio riguarda una riga sola, anche il suo oggetto
  const col = /^(?:Non posso[^']*c|C)olonna '([^']+)'(?:, riga \d+ \((\w+)\))?/.exec(i.msg);
  if (i.how) return [sid, i.file || '', col ? col.slice(1).filter(Boolean).join(' ') : (/^((?:FLT|SRF|UNT)_\d{4}_\d{3}|[^\s:]+):\s/.exec(i.msg) || /^Riga \d+.*?'([^']+)'/.exec(i.msg) || [])[1] || '', i.how.replace(/\d+/g, '#')].join('|');
  const m = i.msg.replace(/\([^)]*\)/g, ''), counted = /^(\d+|Un[ao]?|Più|Geo-IT3D)\b/.test(m);
  return [sid, i.file || '', (counted ? m.replace(/:.*$/, '').replace(/^\S+\s+\S+\s+\S+/, '') + (/(type|color|age|id|_uom)\w*/.exec(m) || [''])[0] : m).replace(/\b(?!(?:FLT|SRF|UNT)_)\d+(?![\w])/g, '#')].join('|');
}
// voci salvate quando i messaggi dei CSV erano scritti in un altro modo: non si riconoscono più e sembrerebbero risolte
const VECCHIE = /^(codifica|struttura|numeri|booleani|id|codici|carg)\||^geoit3d\|[^|]*\.csv\|/;
const msgFull = i => i.msg + (i.more ? ' ' + i.more.join('; ') + '.' : '');
function syncLista(manual) {
  let name = pkgKey(state.name);
  // file sciolti, senza il nome di uno ZIP o di una cartella: il modello si riconosce dal descriptor
  if (name === 'pacchetto') try { const f = state.input.find(x => G.base(x.path) === 'descriptor.json'), j = JSON.parse(G.decode(f.bytes).text.replace(/^\ufeff/, '')); name += '_' + slug([j.code, j.name].filter(Boolean).join('_')); } catch (e) { /* descriptor assente o non leggibile */ }
  if (LISTA.name !== name || (state.demo && !state.touched)) {
    LISTA.name = name; LISTA.m = new Map(); LISTA.run = 0; LISTA.open = false;
    if (!state.demo) try { JSON.parse(localStorage.getItem(listKey()) || '[]').filter(v => v.v === 2 || !VECCHIE.test(v.k)).forEach(v => LISTA.m.set(v.k, Object.assign(v, { run: -1 }))); } catch (e) { /* lista non leggibile o modalità privata */ }
  }
  LISTA.run++;
  LISTA.m.forEach(v => { v.now = false; });
  const used = new Map();
  state.R.sections.forEach(s => s.items.forEach(i => {
    if (i.level === 'ok' || i.fix) return;
    let k = itemKey(s.id, i); const n = used.get(k) || 0; used.set(k, n + 1); if (n) k += '#' + n; i.key = k;
    const v = LISTA.m.get(k);
    if (v) Object.assign(v, { v: 2, file: i.file || '', msg: msgFull(i), how: i.how || '', level: i.level, man: manual.includes(i), now: true });
    else if (manual.includes(i)) addLista(i);
  }));
}
const addLista = i => LISTA.m.set(i.key, { v: 2, k: i.key, file: i.file || '', msg: msgFull(i), how: i.how || '', level: i.level, man: i.level === 'err' || !!i.block, note: '', done: false, run: -1, now: true });
function saveLista() {
  if (state.demo) return;
  const a = [...LISTA.m.values()].filter(v => v.note.trim() || v.done);
  try { if (a.length) localStorage.setItem(listKey(), JSON.stringify(a)); else localStorage.removeItem(listKey()); } catch (e) { /* modalità privata */ }
}
// stato di una voce: risolto se la verifica non trova più il problema; spuntato ma ancora presente se è stato ricontrollato dopo
const listStato = v => !v.now ? ['ok', 'risolto'] : !v.done ? ['', v.man ? 'da correggere' : 'avviso con nota'] : !v.man ? ['ok', 'avviso letto'] : v.run < LISTA.run ? ['warn', 'segnato come corretto, ma la verifica lo trova ancora'] : ['ok', 'corretto, da ricontrollare'];
// spunta e nota sotto ogni problema: si scrivono lì, la lista le raccoglie
function notaHTML(i) {
  const v = LISTA.m.get(i.key), man = v ? v.man : i.level === 'err' || !!i.block, s = v && v.done ? listStato(v) : null;
  return `<div class="nota" data-nk="${esc(i.key)}"><label class="n-chk"><input type="checkbox" ${v && v.done ? 'checked' : ''}> ${man ? 'L\'ho corretto nei miei file' : 'Letto'}</label><button class="lnk" type="button" data-nopen ${v && v.note ? 'hidden' : ''}>Aggiungi una nota</button><span class="li-st ${s ? s[0] : ''}">${s && s[0] === 'warn' ? 'ma la verifica lo trova ancora' : ''}</span>
    <div class="n-box" ${v && v.note ? '' : 'hidden'}><textarea rows="1" maxlength="1000" placeholder="Per esempio: chi deve correggerlo, cosa controllare" aria-label="Nota su questo problema">${esc(v ? v.note : '')}</textarea><small class="mute" aria-live="polite"></small></div></div>`;
}
function renderLista() {
  const a = [...LISTA.m.values()].sort((x, y) => Number(y.now) - Number(x.now) || Number(y.man) - Number(x.man)), box = $('#lista');
  if (!a.length) { box.innerHTML = ''; return; }
  const man = a.filter(v => v.man), ok = man.filter(v => listStato(v)[0] === 'ok').length, todo = man.length - ok, notes = a.filter(v => v.note.trim()).length;
  const sum = [man.length ? `${ok} di ${man.length} ${man.length === 1 ? 'corretto' : 'corretti'}` : '', notes ? `${notes} ${notes === 1 ? 'nota' : 'note'}` : 'nessuna nota'].filter(Boolean).join(' · ');
  box.innerHTML = `<details class="sec pk li-sec" ${LISTA.open ? 'open' : ''}><summary><span class="dot ${todo ? 'err' : 'ok'}">${todo || ICON.ok}</span><div><h3>Le tue note e correzioni, da scaricare</h3><span class="mute">Le note si scrivono più in basso, sotto ogni problema: qui le ritrovi tutte insieme. <b id="listaSum">${sum}</b></span></div><span class="pk-open">Apri</span></summary>
    <div class="pk-in"><p class="mute">Questo elenco si compila da solo. Per scrivere una nota o segnare una correzione, premi «Vai al problema» nell'elenco qui sotto: spunta e nota sono sotto il messaggio. Quando aggiungi i file modificati, i problemi che non ci sono più diventano «risolti». ${state.demo ? 'Questo è l\'esempio: spunte e note non vengono conservate.' : 'Spunte e note restano salvate in questo browser e non vengono inviate a nessuno.'}</p>
    <ul class="li-list">${a.map(v => { const s = listStato(v); return `<li class="${v.now ? '' : 'gone'}"><span class="li-st ${s[0]}">${s[1]}</span><div>${v.file ? `<span class="f">${esc(v.file)}</span> ` : ''}<span class="li-msg">${esc(v.msg)}</span>${v.note.trim() ? `<div class="li-note">${esc(v.note.trim())}</div>` : ''}</div>${v.now ? `<button class="lnk" type="button" data-goitem="${esc(v.k)}">Vai al problema</button>` : ''}</li>`; }).join('')}</ul>
    <p class="pk-act"><button class="btn sm" type="button" id="listaCsv" data-tip="Una tabella da aprire in Excel o da mandare a un collega: stato, file, problema, come si corregge e nota. Spunte e note finiscono anche nel log.">Scarica il riepilogo (.csv)</button><button class="lnk" type="button" id="listaClear">Cancella note e spunte</button></p></div></details>`;
}
const listaTesto = () => {
  const a = [...LISTA.m.values()].filter(v => v.note.trim() || v.done); if (!a.length) return '';
  return '\n\n' + ['-'.repeat(60), 'NOTE SULLE CORREZIONI', '-'.repeat(60)].concat(a.map(v => `[${listStato(v)[1]}] ${v.file ? v.file + ': ' : ''}${v.msg}${v.note.trim() ? `\n     Nota: ${v.note.trim().replace(/\s*\n\s*/g, ' / ')}` : ''}`)).join('\n') + '\n';
};
// la voce di un problema; un avviso entra nel riepilogo solo se ha una spunta o una nota
const voce = k => { const i = state.R.sections.flatMap(s => s.items).find(x => x.key === k); if (i && !LISTA.m.has(k)) addLista(i); return LISTA.m.get(k); };
// nella vista per oggetto lo stesso problema può comparire più volte
const gemelli = n => [...document.querySelectorAll('#secs [data-nk]')].filter(x => x !== n && x.dataset.nk === n.dataset.nk);
const pulisci = v => { if (!v.man && !v.done && !v.note.trim()) LISTA.m.delete(v.k); saveLista(); renderLista(); };
$('#lista').addEventListener('toggle', e => { if (e.target.matches('.li-sec')) LISTA.open = e.target.open; }, true);
$('#secs').addEventListener('input', e => {
  const n = e.target.closest('[data-nk]'); if (!n || e.target.tagName !== 'TEXTAREA') return;
  const v = voce(n.dataset.nk); v.note = e.target.value; pulisci(v);
  gemelli(n).forEach(x => { x.querySelector('textarea').value = v.note; x.querySelector('.n-box').hidden = false; x.querySelector('[data-nopen]').hidden = true; });
  n.querySelector('.n-box small').textContent = state.demo ? 'Nell\'esempio la nota non viene conservata.' : 'Salvata in questo browser. La trovi anche nel riepilogo e nel log.';
});
$('#secs').addEventListener('change', e => {
  const n = e.target.closest('[data-nk]'); if (!n || e.target.type !== 'checkbox') return;
  const v = voce(n.dataset.nk); v.done = e.target.checked; v.run = LISTA.run; n.querySelector('.li-st').textContent = ''; pulisci(v);
  gemelli(n).forEach(x => { x.querySelector('input').checked = v.done; x.querySelector('.li-st').textContent = ''; });
  if (v.done && v.man) toast('Segnato. Per verificarlo usa «Ricarica i file corretti e ricontrolla»');
});
$('#secs').addEventListener('click', e => {
  const b = e.target.closest('[data-nopen]'); if (!b) return;
  b.hidden = true; const box = b.parentNode.querySelector('.n-box'); box.hidden = false; box.querySelector('textarea').focus();
});
$('#lista').addEventListener('click', e => {
  const g = e.target.closest('[data-goitem]');
  if (g) {
    filter = 'all'; view = 'sec'; renderSecs();
    const n = [...document.querySelectorAll('#secs [data-nk]')].find(x => x.dataset.nk === g.dataset.goitem);
    if (n) { n.closest('details.sec').open = true; const li = n.closest('li'); li.scrollIntoView({ block: 'center' }); li.classList.add('flash'); n.querySelector('input').focus({ preventScroll: true }); }
  }
  if (e.target.closest('#listaCsv')) {
    // le celle che cominciano con = + - @ in Excel diventerebbero formule
    const q = s => { s = String(s).replace(/\r?\n/g, ' '); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const rows = [['Stato', 'File', 'Problema', 'Come si corregge', 'Nota']].concat([...LISTA.m.values()].map(v => [listStato(v)[1], v.file, v.msg, v.how, v.note]));
    save(`correzioni_${LISTA.name}.csv`, '﻿' + rows.map(r => r.map(q).join(';')).join('\r\n') + '\r\n');
  }
  if (e.target.closest('#listaClear') && confirm('Cancello tutte le note e le spunte di questo modello?')) { LISTA.m.forEach((v, k) => { if (!v.now || !v.man) LISTA.m.delete(k); else { v.note = ''; v.done = false; } }); saveLista(); renderLista(); renderSecs(); }
});

/* ---------- file del pacchetto: mancanti, nomi simili, aggiunte ---------- */
// parole che fanno pensare a un file anche quando il nome è diverso (es. faglie.ts → faults.ts)
const HINT = { 'dem.ts': /dem|dtm|topo/i, 'faults.ts': /fault|fagli|flt/i, 'horizons.ts': /horiz|orizz|surf|superf|srf/i, 'units.ts': /unit|unt/i, 'descriptor.json': /descr|meta/i };
const extOf = n => (n.match(/\.[^.]+$/) || [''])[0].toLowerCase();
const ignored = p => { const b = G.base(p); return !b || b.startsWith('.') || /__MACOSX/.test(p); };
// nomi simili (Levenshtein), poi parole chiave; se manca un solo file con quell'estensione
// e c'è un solo file non previsto con la stessa estensione, propone quello
function suggest(r, others, missing) {
  const near = others.map(o => [o, G.lev(o, r)]).filter(([, d]) => d <= Math.max(3, Math.round(r.length * 0.3))).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  const hint = HINT[r] ? others.filter(o => extOf(o) === extOf(r) && HINT[r].test(o)) : [];
  const strong = [...new Set([...near, ...hint])];
  if (strong.length) return strong.slice(0, 3);
  const sameExt = others.filter(o => extOf(o) === extOf(r)), missExt = missing.filter(m => extOf(m) === extOf(r));
  return sameExt.length === 1 && missExt.length === 1 ? sameExt : [];
}
function renderPkg() {
  const { R, input } = state, have = R.names || {};
  const missing = R.need.filter(r => !have[r]), absent = R.absent.filter(r => G.MAYBE[r]), can = missing.concat(R.absent), others = Object.keys(have).filter(n => !G.REQUIRED.includes(n) && !G.OPTIONAL[n]);
  const used = new Set(Object.values(have));
  const miss = missing.concat(absent).map(r => {
    const sug = suggest(r, others, can), opt = absent.includes(r);
    return `<li><span class="dot ${opt ? 'warn' : 'err'}">${opt ? ICON.warn : ICON.err}</span><div><b><code>${esc(r)}</code> ${opt ? 'non c\'è' : 'non trovato'}</b>${opt ? `<br><span class="mute">Può mancare solo se il modello non ha ${G.MAYBE[r].what}. Se l'hai dimenticato, aggiungilo con le sue tabelle CSV.</span>` : ''}${sug.length ? `<br><span class="mute">Fra i file caricati c'è un nome simile: con un clic lo rinomino e ripeto la verifica.</span>` : ''}
      <div class="pk-act">${sug.map(o => `<button class="btn sm main" type="button" data-ren="${esc(o)}" data-to="${esc(r)}">Usa ${esc(o)}</button>`).join('')}
      ${others.length ? `<select data-to="${esc(r)}" aria-label="Scegli il file da usare come ${esc(r)}"><option value="">Scegli fra i file caricati…</option>${others.map(o => `<option value="${esc(o)}">${esc(o)}</option>`).join('')}</select>` : ''}
      <button class="btn sm" type="button" data-add="${esc(r)}">Carica ${esc(r)}</button>${r === 'descriptor.json' ? ' <button class="btn sm" type="button" data-descgo>Crealo qui</button>' : ''}</div></div></li>`;
  }).join('');
  const rows = input.map((f, i) => {
    const b = G.base(f.path);
    const st = ignored(f.path) ? ['na', 'ignorato'] : !used.has(f) ? ['warn', 'doppione, non usato'] : f.skip ? ['warn', 'troppo grande, non letto'] : G.REQUIRED.includes(b) ? ['ok', 'riconosciuto'] : G.OPTIONAL[b] ? ['ok', 'facoltativo'] : ['warn', 'non previsto'];
    const ren = st[1] === 'non previsto' && can.length ? `<select data-ren-i="${i}" aria-label="Rinomina ${esc(b)}"><option value="">Rinomina in…</option>${can.map(m => `<option value="${esc(m)}">${esc(m)}</option>`).join('')}</select>` : '';
    return `<tr><td>${esc(f.path)}</td><td>${size(f.skip ? f.skip.size : f.bytes.length)}</td><td><span class="st ${st[0]}">${st[1]}</span></td><td><span class="pk-row">${ren}${b === 'descriptor.json' && used.has(f) ? '<button class="btn sm" type="button" data-descgo>Modifica</button>' : ''}<button class="btn sm" type="button" data-add="${esc(b)}" aria-label="Ricarica ${esc(f.path)}" data-tip="Scegli la versione corretta di questo file: sostituisce quella caricata e la verifica riparte da sola.">Ricarica</button><button class="btn sm" type="button" data-del="${i}" aria-label="Togli ${esc(f.path)}">Togli</button></span></td></tr>`;
  }).join('');
  const n = missing.length;
  $('#pkg').innerHTML = `<details class="sec pk" ${n ? 'open' : ''}><summary><span class="dot ${n ? 'err' : 'ok'}">${n ? ICON.err : ICON.ok}</span><div><h3>File del pacchetto necessari: ${n ? `${n === 1 ? 'ne manca 1' : `ne mancano ${n}`} su ${R.need.length}` : `${[8, 11].includes(R.need.length) ? 'tutti gli' : 'tutti i'} ${R.need.length} presenti`}</h3><span class="mute">${input.length} file caricati${absent.length ? `, senza ${absent.join(' e ')}` : ''}${others.length ? `, ${others.length} ${others.length === 1 ? 'non previsto' : 'non previsti'}` : ''}. Puoi aggiungere, rinominare o togliere file: la verifica riparte da sola.</span></div><span class="pk-open">${n ? '' : 'Rivedi'}</span></summary>
    <div class="pk-in">${miss ? `<ul class="items pk-miss">${miss}</ul>` : ''}
    <h4>File caricati</h4>
    <div class="tbl pk-tbl"><table><thead><tr><th>File</th><th>Dimensione</th><th>Stato</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="pk-act"><button class="btn sm" type="button" data-add="">Aggiungi altri file</button><span class="mute">anche uno ZIP o più file insieme; un file con lo stesso nome sostituisce quello caricato</span></p></div></details>`;
}
let addAs = '';
const renameAt = (i, to) => { const input = state.input.map((f, k) => k === i ? Object.assign({}, f, { path: f.path.replace(/[^\\/]*$/, '') + to }) : f); toast(`${G.base(state.input[i].path)} → ${to}: verifica ripetuta`); redo(input); };
const renameBase = (from, to) => { const i = state.input.findIndex(f => !ignored(f.path) && G.base(f.path) === from); if (i >= 0) renameAt(i, to); };
$('#pkgWrap').addEventListener('click', e => {
  if (!state) return;
  const r = e.target.closest('[data-ren]'); if (r) { renameBase(r.dataset.ren, r.dataset.to); return; }
  const d = e.target.closest('[data-del]'); if (d) { const i = Number(d.dataset.del), p = state.input[i].path; toast(`Tolto ${G.base(p)}: verifica ripetuta`); redo(state.input.filter((_, k) => k !== i)); return; }
  const a = e.target.closest('[data-add]'); if (a) { addAs = a.dataset.add; reUp = false; const inp = $('#inAdd'); inp.multiple = !addAs; inp.accept = addAs ? extOf(addAs) + ',.zip' : '.zip,.csv,.ts,.json'; inp.click(); }
});
$('#pkgWrap').addEventListener('change', e => {
  if (!state || !e.target.value) return;
  if (e.target.dataset.to) renameBase(e.target.value, e.target.dataset.to);
  else if (e.target.dataset.renI) renameAt(Number(e.target.dataset.renI), e.target.value);
});
// uno ZIP ricaricato senza un nome di destinazione è un pacchetto nuovo; i file singoli sostituiscono quelli con lo stesso nome
let reUp = false;
$('#inAdd').addEventListener('change', e => { const fl = [...e.target.files], nuovo = reUp && fl.some(f => /\.zip$/i.test(f.name)); reUp = false; pick(fl, nuovo ? {} : { add: true, as: addAs }); e.target.value = ''; });
// una voce dell'elenco: messaggio, etichette e, per i codici non validi, un campo con ricerca per scegliere quello giusto
function itemHTML(i, showFile = true) {
  const pickers = i.codes && i.bad && D.domains[i.codes] ? `<div class="cpick">${i.bad.slice(0, 6).map(v => `<label><code>${esc(v)}</code> →<input list="dl-${esc(i.codes)}" data-cfile="${esc(i.file)}" data-ccol="${esc(i.codes)}" data-cfrom="${esc(v)}" placeholder="cerca codice o parola" autocomplete="off"></label><button class="btn sm" type="button" data-capply>Applica</button>`).join('')}</div>` : '';
  return `<li><span class="dot ${i.level}">${ICON[i.level]}</span><div>${showFile && i.file ? `<span class="f">${esc(i.file)}</span><br>` : ''}${esc(i.msg)}${i.more ? `<ul class="more-l">${i.more.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}${i.block && i.level !== 'ok' ? '<span class="tag blk">blocca Geo-IT3D</span>' : ''}${i.extra ? '<span class="tag">verifica aggiuntiva</span>' : ''}${i.fix ? `<span class="fx">${i.fix.guess ? 'correzione proposta' : 'si corregge in automatico'}</span>` : ''}${i.how && !i.fix ? `<div class="how"><b>Come si corregge</b> ${esc(i.how)}${i.fmt ? `<br>${fmtHTML([i.file])}` : ''}</div>` : ''}${i.ref ? `<span class="lgref"><a href="${LG_URL}" target="_blank" rel="noopener">Linee guida</a> ${esc(i.ref)}</span>` : ''}${pickers}${i.key ? notaHTML(i) : ''}</div></li>`;
}
// elenchi per la ricerca nei campi codice (datalist): codice + significato
function codeLists() {
  const box = $('#dlists'); if (!box || box.dataset.ready) return;
  box.innerHTML = Object.keys(D.domains).map(k => `<datalist id="dl-${esc(k)}">${D.domains[k].map(c => { let L = k.startsWith('color') ? [D.colors[String(parseInt(c, 10))] || ''] : D.labels[c] || ['']; const it = glossTerm(c); if (it) L = [it + ' · ' + L[0]]; return `<option value="${esc(c)}">${esc(L[0])}</option>`; }).join('')}</datalist>`).join('');
  box.dataset.ready = '1';
}
function renderSecs() {
  const { R } = state;
  codeLists();
  $('#filt').innerHTML = `<span class="mute">Mostra:</span>` + [['all', 'Tutto'], ['err', 'Solo errori'], ['warn', 'Solo avvisi'], ['ok', 'Solo superate']].map(f => `<button class="btn" type="button" data-f="${f[0]}" aria-pressed="${filter === f[0]}">${f[1]}</button>`).join('')
    + `<span class="seg" role="group" aria-label="Raggruppa"><button type="button" data-view="sec" aria-pressed="${view === 'sec'}">Per controllo</button><button type="button" data-view="obj" aria-pressed="${view === 'obj'}">Per oggetto</button></span>`;
  if (view === 'obj') { renderObjs(); return; }
  $('#secs').innerHTML = R.sections.filter(s => filter === 'all' || s.items.some(i => i.level === filter)).map(s => {
    const n = { err: 0, warn: 0, ok: 0 }; s.items.forEach(i => n[i.level]++);
    const items = s.items.filter(i => filter === 'all' || i.level === filter), ref = REF[s.id];
    const refHTML = ref ? `<li class="ref"><span></span><details><summary>Esempio: come va scritto</summary><p class="mute">È un esempio generico, non viene dai tuoi file. <a href="${LG_URL}" target="_blank" rel="noopener">Linee guida</a> ${esc(ref[0])}</p><div class="exs"><div><b>Scritto bene</b><pre>${esc(ref[1])}</pre></div><div><b>Scritto male</b><pre>${esc(ref[2])}</pre></div></div></details></li>` : '';
    return `<details class="sec" id="s-${s.id}" ${(n.err || s.items.some(i => i.block && i.level !== 'ok')) && filter !== 'ok' || filter === 'warn' ? 'open' : ''}><summary><span class="dot ${n.err ? 'err' : n.warn ? 'warn' : s.items.length ? 'ok' : 'na'}">${n.err ? ICON.err : n.warn ? ICON.warn : s.items.length ? ICON.ok : '·'}</span><div><h3>${esc(s.title)}</h3><span class="mute">${esc(s.desc)}</span></div><span class="tally">${n.err ? `<i class="e">${n.err}</i>` : ''}${n.warn ? `<i class="w">${n.warn}</i>` : ''}${n.ok ? `<i class="o">${n.ok}</i>` : ''}</span></summary><ul class="items">${items.length ? items.map(i => itemHTML(i)).join('') : s.id === 'descriptor' && !s.items.length ? '' : '<li><span></span><span class="mute">Niente da mostrare con questo filtro.</span></li>'}${s.id === 'descriptor' ? descForm() : ''}${refHTML}</ul></details>`;
  }).join('');
}
/* ---------- descriptor.json: modulo per compilarlo nella pagina ---------- */
// [chiave, etichetta, aiuto, opzioni]; description è un oggetto con it ed en
const DF = [
  ['code', 'Codice del modello', 'Al massimo 4 caratteri, uguale al code_model dei CSV. Per un foglio CARG è F e il numero del foglio, per esempio F374.', { max: 4, req: true, csv: 'code_model' }],
  ['name', 'Nome', 'Al massimo 15 caratteri, spazi compresi: di solito il nome del foglio. È lo stesso name_model dei CSV.', { max: 15, req: true, csv: 'name_model' }],
  ['it', 'Descrizione in italiano', 'Breve testo sul contenuto del modello, con la profondità massima raggiunta.', { area: true, req: true }],
  ['en', 'Descrizione in inglese', 'Facoltativa, ma consigliata.', { area: true }],
  ['author', 'Autori', 'Nella forma N. Cognome, separati da una virgola.', { req: true }],
  ['source', 'Proprietario del modello', 'Per i modelli CARG: ISPRA – Servizio Geologico d\'Italia. Altrimenti l\'ente che detiene il dato.', { req: true, def: 'ISPRA – Servizio Geologico d\'Italia' }],
  ['doi', 'DOI', 'Per i modelli CARG lo assegna ISPRA: puoi lasciarlo vuoto.', {}],
  ['license', 'Licenza', 'Sempre CC-BY-4.0.', { req: true, def: 'CC-BY-4.0' }],
  ['creation_datetime', 'Data di creazione o ultimo aggiornamento', 'La indicano gli autori.', { date: true, req: true }],
  ['publication_datetime', 'Data di pubblicazione', 'La indica ISPRA, ma il controllo vuole comunque una data: se non la sai, usa quella di creazione.', { date: true, req: true }]
];
const isoDay = v => { const s = String(v == null ? '' : v).trim(), a = /^(\d{4}-\d{2}-\d{2})/.exec(s), b = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(s); return a ? a[1] : b ? `${b[3]}-${b[2].padStart(2, '0')}-${b[1].padStart(2, '0')}` : ''; };
const descHas = () => state.input.some(f => !ignored(f.path) && G.base(f.path) === 'descriptor.json');
const descRaw = k => { const j = state.R.descriptor || {}; return k in j ? j[k] : j[k.replace('_datetime', ' datetime')]; };
// il valore più frequente di una colonna nei CSV, per proporre codice e nome
function csvVal(c) { const m = {}; Object.values(state.R.tables).forEach(t => t.rows.forEach(o => { const v = (o[c] || '').trim(); if (v) m[v] = (m[v] || 0) + 1; })); return Object.keys(m).sort((a, b) => m[b] - m[a])[0] || ''; }
function descVal([k, , , o]) {
  if (state.draft && k in state.draft) return state.draft[k];
  const d = descRaw('description'), v = k === 'it' ? (d && typeof d === 'object' ? d.it : d) : k === 'en' ? (d && typeof d === 'object' ? d.en : '') : descRaw(k);
  if (o.date) return isoDay(v);
  if (v != null && v !== '') return typeof v === 'object' ? (Array.isArray(v) ? v.join(', ') : '') : String(v);
  return state.R.descriptor ? '' : o.def || (o.csv ? csvVal(o.csv) : '');
}
// cosa non va nel valore scritto, detto subito sotto il campo
function descBad(f, v) {
  const [, , , o] = f, s = v.trim();
  if (!s) return o.req ? 'Da compilare.' : '';
  if (o.max && s.length > o.max) return `Troppo lungo: ${s.length} caratteri su ${o.max}.`;
  const c = o.csv === 'code_model' ? csvVal(o.csv) : ''; return c && c !== s ? `Nei CSV il code_model è '${c}': devono essere uguali.` : '';
}
function descForm() {
  const has = descHas(), j = state.R.descriptor, open = state.descOpen || !j || state.R.sections.find(s => s.id === 'descriptor').items.some(i => i.level === 'err');
  const rows = DF.map(f => {
    const [k, lab, help, o] = f, v = descVal(f), bad = descBad(f, v), sug = o.csv ? csvVal(o.csv) : '', a = `id="df-${k}" data-dk="${k}" aria-describedby="dh-${k} db-${k}"${bad ? ' aria-invalid="true"' : ''}`;
    return `<div class="df${o.area ? ' wide' : ''}"><label for="df-${k}">${esc(lab)}${o.req ? '' : ' <span class="mute">(facoltativo)</span>'}</label>${o.area ? `<textarea ${a} rows="3">${esc(v)}</textarea>` : `<input ${a} type="${o.date ? 'date' : 'text'}" value="${esc(v)}" autocomplete="off">`}
      <small class="bad" id="db-${k}" aria-live="polite">${esc(bad)}</small><small class="mute" id="dh-${k}">${esc(help)}${sug && sug.length <= o.max ? ` <button class="lnk" type="button" data-dsug="${esc(sug)}" data-dfor="${k}" ${sug === v ? 'hidden' : ''}>Usa «${esc(sug)}» dei CSV</button>` : ''}</small></div>`;
  }).join('');
  return `<li class="desc"><span></span><details id="descBox" ${open ? 'open' : ''}><summary>${has ? 'Modifica descriptor.json qui' : 'Crea descriptor.json qui'}</summary>
    <p class="mute">${!has ? 'Il file manca: compila i campi e lo creo io.' : !j ? 'Il file attuale non si legge come JSON: salvando viene riscritto da capo con questi valori.' : 'Cambia i campi che servono: il file viene riscritto con il formato giusto. Il tuo file originale non cambia.'}</p>
    <form id="descForm" novalidate><div class="dfs">${rows}</div><p class="pk-act"><button class="btn main" type="submit">Salva e ricontrolla</button><button class="btn" type="button" data-dreset ${state.draft ? '' : 'hidden'}>Annulla le modifiche</button></p></form></details></li>`;
}
function descSave() {
  const v = Object.fromEntries(DF.map(f => [f[0], descVal(f).trim()])), old = state.R.descriptor || {}, out = {};
  const day = k => { const s = String(descRaw(k) || ''); return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(s) && s.slice(0, 10) === v[k] ? s : `${v[k]}T00:00:00Z`; }; // se il giorno non cambia resta anche l'ora
  const d0 = old.description && typeof old.description === 'object' && !Array.isArray(old.description) ? old.description : {}, d = Object.assign({}, d0, { it: v.it, en: v.en }); if (!v.en) delete d.en;
  for (const k of ['code', 'name', 'description', 'author', 'source', 'doi', 'license']) out[k] = k === 'description' ? d : v[k];
  for (const k of ['creation_datetime', 'publication_datetime']) if (v[k]) out[k] = day(k);
  out.meta_url = old.meta_url === undefined || old.meta_url === '' ? null : old.meta_url;
  for (const k of Object.keys(old)) if (!(k in out) && !/^(creation|publication)[ _]datetime$/.test(k)) out[k] = old[k];
  const bytes = new TextEncoder().encode(JSON.stringify(out, null, 2) + '\n'), i = state.input.findIndex(f => !ignored(f.path) && G.base(f.path) === 'descriptor.json');
  state.draft = null; state.descOpen = true;
  const input = i < 0 ? state.input.concat({ path: 'descriptor.json', bytes }) : state.input.map((f, k) => k === i ? Object.assign({}, f, { bytes }) : f);
  redo(input).then(() => {
    const n = state.R.sections.find(s => s.id === 'descriptor').items.filter(x => x.level === 'err').length;
    toast(n ? `descriptor.json salvato: ${n === 1 ? 'resta 1 errore' : `restano ${n} errori`}` : 'descriptor.json salvato: nessun errore. Scarica lo ZIP per non perderlo');
    filter = 'all'; view = 'sec'; renderSecs(); // la sezione resta in vista anche se non ha più errori
    const s = $('#s-descriptor'); if (s) { s.open = true; s.scrollIntoView({ block: 'start' }); }
  });
}
// porta al modulo da qualunque punto della pagina, sul primo campo da sistemare
function descGo() {
  filter = 'all'; view = 'sec'; state.descOpen = true; renderSecs();
  const s = $('#s-descriptor'); if (!s) return; s.open = true; $('#descBox').open = true;
  const f = s.querySelector('[aria-invalid]') || $('#df-code'); $('#descBox').scrollIntoView({ block: 'start' }); f.focus({ preventScroll: true });
}
document.addEventListener('click', e => {
  if (!state) return;
  if (e.target.closest('[data-descgo]')) { descGo(); return; }
  const g = e.target.closest('[data-dsug]'); if (g) { const i = $('#df-' + g.dataset.dfor); i.value = g.dataset.dsug; i.dispatchEvent(new Event('input', { bubbles: true })); i.focus(); return; }
  if (e.target.closest('[data-dreset]')) { state.draft = null; descGo(); }
});
// ciò che si scrive resta anche se la sezione viene ridisegnata (filtri, altre correzioni)
$('#secs').addEventListener('input', e => {
  const k = e.target.dataset && e.target.dataset.dk; if (!k) return;
  const f = DF.find(x => x[0] === k), v = e.target.value; (state.draft || (state.draft = {}))[k] = v;
  const b = descBad(f, v); $('#db-' + k).textContent = b; if (b) e.target.setAttribute('aria-invalid', 'true'); else e.target.removeAttribute('aria-invalid');
  const s = document.querySelector(`[data-dfor="${k}"]`); if (s) s.hidden = s.dataset.dsug === v;
  document.querySelector('[data-dreset]').hidden = false;
});
$('#secs').addEventListener('submit', e => { if (e.target.id === 'descForm') { e.preventDefault(); descSave(); } });
$('#secs').addEventListener('toggle', e => { if (e.target.id === 'descBox' && state) state.descOpen = e.target.open; }, true);

// vista per oggetto: ogni faglia, superficie o unità con i suoi problemi; il resto raggruppato per file
function renderObjs() {
  const { R } = state, groups = new Map(), lv = filter === 'all' ? ['err', 'warn'] : [filter];
  const put = (k, i) => { if (!groups.has(k)) groups.set(k, []); if (!groups.get(k).includes(i)) groups.get(k).push(i); };
  R.sections.forEach(s => s.items.forEach(i => {
    if (!lv.includes(i.level)) return;
    const ids = new Set((i.ids || []).concat(i.msg.match(OBJ_RE) || []));
    if (ids.size) ids.forEach(id => put(id, i)); else put('file:' + (i.file || 'pacchetto'), i);
  }));
  const kind = { FLT: ['Faglia', 'main_fault_attributes.csv', 'name_fault'], SRF: ['Superficie', 'main_horizon_attributes.csv', 'name_surface'], UNT: ['Unità', 'main_unit_attributes.csv', 'name_unit'] };
  const keys = [...groups.keys()].sort((a, b) => (a.startsWith('file:') ? 1 : 0) - (b.startsWith('file:') ? 1 : 0) || a.localeCompare(b));
  $('#secs').innerHTML = keys.length ? keys.map(k => {
    const items = groups.get(k), worst = items.some(i => i.level === 'err') ? 'err' : items.some(i => i.level === 'warn') ? 'warn' : 'ok';
    if (k.startsWith('file:')) return `<details class="sec obj" open><summary><span class="dot ${worst}">${ICON[worst]}</span><div><h3><code>${esc(k.slice(5))}</code></h3><span class="mute">Problemi del file, non di un singolo oggetto</span></div><span class="tally"><i class="${worst === 'err' ? 'e' : 'w'}">${items.length}</i></span></summary><ul class="items">${items.map(i => itemHTML(i, false)).join('')}</ul></details>`;
    const K = kind[k.slice(0, 3)], t = R.tables[K[1]], row = t && t.rows.find(o => o.id === k), m = V3 && V3.meshes && V3.meshes.find(x => x.userData.s.name === k);
    return `<details class="sec obj" open><summary><span class="dot ${worst}">${ICON[worst]}</span><div><h3><code>${esc(k)}</code> ${row && row[K[2]] ? esc(row[K[2]]) : ''}</h3><span class="mute">${K[0]}${row ? '' : ' · nessuna riga in ' + K[1]}</span></div><span class="tally">${m ? `<button class="btn sm" type="button" data-show="${esc(k)}">Mostra nel 3D</button>` : ''}<i class="${worst === 'err' ? 'e' : 'w'}">${items.length}</i></span></summary><ul class="items">${items.map(i => itemHTML(i)).join('')}</ul></details>`;
  }).join('') : '<p class="mute">Nessun problema da mostrare con questo filtro.</p>';
}
// sostituisce valori in una colonna di un CSV del pacchetto caricato (rispetta BOM e fine riga) e ripete la verifica
function editCSV(n, c, map) {
  const i = state.input.findIndex(f => !ignored(f.path) && G.base(f.path) === n); if (i < 0) return 0;
  const d = G.decode(state.input[i].bytes), crlf = /\r\n/.test(d.text), p = G.parseCSV(d.text, ','), k = (p.rows[0] || []).map(h => h.trim()).indexOf(c);
  if (k < 0) return 0;
  let cnt = 0; p.rows.forEach((r, j) => { if (j && Object.prototype.hasOwnProperty.call(map, r[k])) { r[k] = map[r[k]]; cnt++; } });
  const text = (d.bom ? '﻿' : '') + p.rows.map(r => r.map(v => /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v).join(',')).join(crlf ? '\r\n' : '\n') + (crlf ? '\r\n' : '\n');
  const input = state.input.map((f, j) => j === i ? Object.assign({}, f, { bytes: new TextEncoder().encode(text) }) : f);
  redo(input); return cnt;
}
document.addEventListener('click', e => {
  const g = e.target.closest('[data-goto]'); if (g && state) { filter = g.dataset.goto; view = 'sec'; renderSecs(); $('#filt').scrollIntoView(); const b = $(`#filt [data-f="${filter}"]`); if (b) b.focus({ preventScroll: true }); return; }
  const f = e.target.closest('[data-f]'); if (f && state) { filter = f.dataset.f; renderSecs(); return; }
  const v = e.target.closest('[data-view]'); if (v && state) { view = v.dataset.view; renderSecs(); return; }
  const sh = e.target.closest('[data-show]'); if (sh && V3) { e.preventDefault(); const m = V3.meshes.find(x => x.userData.s.name === sh.dataset.show); if (m) { select(m); focusOn(m); $('#vista').scrollIntoView({ behavior: 'smooth' }); } return; }
  const ap = e.target.closest('[data-capply]'); if (ap && state) {
    const inp = ap.previousElementSibling.querySelector('input'), to = inp.value.trim(), col = inp.dataset.ccol, dom = D.domains[col] || [];
    const hit = dom.find(c => c === to) || dom.find(c => c.toLowerCase() === to.toLowerCase());
    if (!hit) { toast('Scegli un codice dall\'elenco'); inp.focus(); return; }
    const cnt = editCSV(inp.dataset.cfile, col, { [inp.dataset.cfrom]: hit });
    if (cnt) toast(`${inp.dataset.cfrom} → ${hit} in ${cnt} ${cnt === 1 ? 'riga' : 'righe'}: verifica ripetuta`);
    return;
  }
  const o = e.target.closest('[data-open]'); if (o) { e.preventDefault(); if (filter !== 'all' || view !== 'sec') { filter = 'all'; view = 'sec'; renderSecs(); } const d = document.getElementById('s-' + o.dataset.open); if (d) { d.open = true; d.scrollIntoView(); } }
});
$('#plan').addEventListener('click', e => {
  if (e.target.closest('#applyFix') && state) {
    applyAll().then(() => { const b = $('#dlFix'); if (b) { b.scrollIntoView({ block: 'center' }); b.focus({ preventScroll: true }); b.closest('section').classList.add('flash'); } });
  }
  const m = e.target.closest('[data-fmt]'); if (m) { save(m.dataset.fmt, new Blob([G.templates()[m.dataset.fmt]], { type: 'text/csv' })); return; }
  if (e.target.closest('#reUp')) { addAs = ''; reUp = true; const inp = $('#inAdd'); inp.multiple = true; inp.accept = '.zip,.csv,.ts,.json'; inp.click(); }
  const dl = e.target.closest('#dlFix'); if (dl) { if (dl.getAttribute('aria-disabled') === 'true') toast(dl.dataset.tip); else dlFix(); }
});
$('#stepper').addEventListener('click', e => { if (e.target.closest('[data-dlfix]')) dlFix(); });
$('#dlRep').addEventListener('click', () => state && save(`log_${slug(state.name)}.txt`, G.report(state.R, meta()) + listaTesto()));
$('#cpRep').addEventListener('click', () => state && copy(G.report(state.R, meta()) + listaTesto()));
// ZIP con la compressione del browser: con un DEM di centinaia di MB è molto più veloce di JSZip
const CRC = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
async function zipBig(files, on) {
  const parts = [], dir = [], d = new Date(), dt = [(d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()];
  const tot = files.reduce((s, f) => s + f[1].length, 0) || 1, STEP = 1 << 24; let off = 0, done = 0;
  const rec = (sig, f, central) => {
    const h = new DataView(new ArrayBuffer(central ? 46 : 30)); let p = 0; const w2 = v => { h.setUint16(p, v, true); p += 2; }, w4 = v => { h.setUint32(p, v, true); p += 4; };
    w4(sig); if (central) w2(20); w2(20); w2(0x0800); w2(8); w2(dt[0]); w2(dt[1]); w4(f.crc); w4(f.csize); w4(f.size); w2(f.name.length); w2(0);
    if (central) { w2(0); w2(0); w2(0); w4(0); w4(f.off); }
    return h.buffer;
  };
  for (const [n, b] of files) {
    const cs = new CompressionStream('deflate-raw'), w = cs.writable.getWriter(), out = new Response(cs.readable).blob(); let c = 0xFFFFFFFF;
    for (let i = 0; i < b.length; i += STEP) {
      const s = b.subarray(i, i + STEP); for (let k = 0; k < s.length; k++) c = CRC[(c ^ s[k]) & 255] ^ (c >>> 8);
      await w.write(s); done += s.length; on(done / tot * 100, `Preparazione dello ZIP · ${fmtMB(done)} di ${fmtMB(tot)}`);
    }
    await w.close(); const body = await out, name = new TextEncoder().encode(n), f = { name, size: b.length, csize: body.size, crc: (c ^ 0xFFFFFFFF) >>> 0, off };
    parts.push(rec(0x04034b50, f), name, body); off += 30 + name.length + body.size; dir.push(rec(0x02014b50, f, true), name);
  }
  const size = dir.reduce((s, x) => s + x.byteLength, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...dir, e.buffer], { type: 'application/zip' });
}
let zipping = false;
async function dlFix() {
  // i file vanno nella radice dello ZIP: Geo-IT3D estrae l'archivio e li cerca lì (niente cartelle, niente file in più)
  if (!state || !window.JSZip || zipping) return;
  const list = Object.entries(state.F.files).filter(([n]) => G.REQUIRED.includes(n) || G.OPTIONAL[n]), fixed = state.F.log.length, name = slug(state.name) + (fixed || state.applied.length ? '_corretto.zip' : '_geoit3d.zip');
  if (window.CompressionStream && list.reduce((s, [, b]) => s + b.length, 0) > 5e7) {
    zipping = true; prog.show($('#pkgProg'));
    try { const o = await zipBig(list, (p, l) => prog.set(p, l)); prog.hide(); await save(name, o); } catch (e) { console.error(e); prog.hide(); toast('Non riesco a creare lo ZIP: ' + e.message); }
    zipping = false; return;
  }
  const z = new JSZip(); for (const [n, b] of list) z.file(n, b);
  save(name, await z.generateAsync({ type: 'blob', compression: 'DEFLATE' }));
}
const slug = s => String(s).replace(/\s*\(.*\)$/, '').replace(/[^\w.-]+/g, '_').slice(0, 60) || 'pacchetto';
const meta = () => ({ name: state.name, date: state.date.toLocaleString('it-IT') });

/* ---------- anteprima 3D ---------- */
let V3 = null;
// saldatura dei vertici coincidenti (coordinate già in scala, modello largo 100): se il TS ripete i vertici
// per ogni triangolo le normali restano per faccia e la superficie sembra sfaccettata. null se non serve.
// superfici enormi (un DEM a 10 m su un foglio ha oltre 10 milioni di triangoli): per l'anteprima i vertici vicini in pianta
// si riducono a uno per cella di una griglia, così la vista resta fluida. Le verifiche usano sempre la geometria completa
const MAXTRI = 1e6, GRID = 500;
function thin(s) {
  const p = s.xyz, n = p.length / 3, b = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) { if (p[i] < b[0]) b[0] = p[i]; if (p[i] > b[2]) b[2] = p[i]; if (p[i + 1] < b[1]) b[1] = p[i + 1]; if (p[i + 1] > b[3]) b[3] = p[i + 1]; }
  const st = Math.max(b[2] - b[0], b[3] - b[1], 1e-9) / GRID, nx = Math.floor((b[2] - b[0]) / st) + 1, ny = Math.floor((b[3] - b[1]) / st) + 1;
  const cell = new Int32Array(nx * ny).fill(-1), rem = new Uint32Array(n), xyz = [], d = [], idx = [], seen = new Set(); let m = 0;
  for (let i = 0; i < n; i++) {
    const x = p[3 * i], y = p[3 * i + 1], cx = Math.floor((x - b[0]) / st), cy = Math.floor((y - b[1]) / st), c = cy * nx + cx;
    // di ogni cella resta il vertice vero più vicino al centro
    const q = (x - b[0] - (cx + 0.5) * st) ** 2 + (y - b[1] - (cy + 0.5) * st) ** 2; let j = cell[c];
    if (j < 0) { j = cell[c] = m++; d.push(Infinity); xyz.push(0, 0, 0); }
    if (q < d[j]) { d[j] = q; xyz[3 * j] = x; xyz[3 * j + 1] = y; xyz[3 * j + 2] = p[3 * i + 2]; }
    rem[i] = j;
  }
  for (let k = 0; k < s.idx.length; k += 3) {
    const a = rem[s.idx[k]], e = rem[s.idx[k + 1]], f = rem[s.idx[k + 2]]; if (a === e || a === f || e === f) continue;
    const u = Math.min(a, e, f), w = Math.max(a, e, f), key = (u * m + (a + e + f - u - w)) * m + w; if (seen.has(key)) continue;
    seen.add(key); idx.push(a, e, f);
  }
  return { xyz, idx };
}
function weld(pos, idx) {
  const n0 = pos.length / 3, map = new Map(), rem = new Uint32Array(n0), out = new Float32Array(pos.length), q = v => Math.round(v * 1e4);
  let n = 0;
  for (let i = 0; i < n0; i++) {
    const k = q(pos[3 * i]) + ',' + q(pos[3 * i + 1]) + ',' + q(pos[3 * i + 2]);
    let j = map.get(k);
    if (j === undefined) { j = n++; map.set(k, j); out[3 * j] = pos[3 * i]; out[3 * j + 1] = pos[3 * i + 1]; out[3 * j + 2] = pos[3 * i + 2]; }
    rem[i] = j;
  }
  if (n === n0) return null;
  const ix = new Uint32Array(idx.length); for (let i = 0; i < idx.length; i++) ix[i] = rem[idx[i]];
  return { pos: out.slice(0, 3 * n), idx: ix };
}
// reticolo dei triangoli, creato solo quando serve
function wires(on) {
  if (!V3 || !V3.meshes) return;
  V3.meshes.forEach(m => {
    if (on && !m.userData.wire) { const l = new THREE.LineSegments(new THREE.WireframeGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 })); l.raycast = () => {}; m.add(l); m.userData.wire = l; }
    if (m.userData.wire) m.userData.wire.visible = on;
  });
  V3.draw();
}
const no3d = () => { const st = $('#stage'); if (!st.querySelector('.nolib')) st.insertAdjacentHTML('beforeend', '<div class="nolib">L\'anteprima 3D ha bisogno di WebGL, che in questo browser non è attivo. Le verifiche sono comunque complete.</div>'); $('#vista').hidden = false; };
function build3d() {
  const { R } = state;
  $('#vista').hidden = !R.surfaces.length; if (!R.surfaces.length) return;
  const stage = $('#stage');
  if (!window.THREE || !THREE.OrbitControls) { no3d(); return; }
  if (!V3) {
    // alpha: lo sfondo è il gradiente CSS dello stage
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); renderer.setClearColor(0x000000, 0); renderer.setPixelRatio(Math.min(2, devicePixelRatio)); stage.prepend(renderer.domElement);
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, 0.1, 5000);
    // luce emisferica (alto/basso) + una luce agganciata alla camera, in alto a sinistra rispetto a chi guarda:
    // la parte inquadrata è sempre illuminata e il rilievo si legge da ogni angolazione
    scene.add(new THREE.HemisphereLight(0xffffff, 0x3a4652, 0.6));
    const head = new THREE.DirectionalLight(0xffffff, 0.7); head.position.set(-0.6, 1, 0.8); camera.add(head); scene.add(camera);
    // mouse: sinistro tenuto premuto sposta, clic sinistro apre le info, destro tenuto premuto ruota, rotella zoom
    const controls = new THREE.OrbitControls(camera, renderer.domElement); controls.enableDamping = false; controls.screenSpacePanning = true;
    controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    // il piano vicino segue lo zoom: più è lontano, più è precisa la profondità fra superfici quasi coincidenti
    const draw = () => { const n = Math.max(0.02, camera.position.distanceTo(controls.target) * 0.01); if (Math.abs(n - camera.near) > n * 0.01) { camera.near = n; camera.updateProjectionMatrix(); } renderer.render(scene, camera); }; controls.addEventListener('change', draw);
    const size = () => { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); draw(); };
    const ro = new ResizeObserver(size); ro.observe(stage);
    const cv = renderer.domElement; let down = null;
    cv.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY, e.button]; stage.dataset.drag = e.button === 2 ? 'rot' : e.button === 0 ? 'pan' : ''; $('#tip').hidden = true; });
    cv.addEventListener('pointerup', e => { stage.dataset.drag = ''; if (!down || down[2] !== 0 || e.button !== 0 || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) { down = null; return; } down = null; pickAt(e); });
    cv.addEventListener('pointermove', e => { if (e.buttons) return; V3.mv = e; if (!V3.raf) V3.raf = requestAnimationFrame(hover); });
    cv.addEventListener('pointerleave', () => { V3.mv = null; hover(); });
    cv.addEventListener('contextmenu', e => e.preventDefault());
    V3 = { renderer, scene, camera, controls, draw, size, root: null, groups: {}, ray: new THREE.Raycaster(), cmode: 'pkg', tone: false };
    const touch = matchMedia('(pointer: coarse)').matches;
    $('#hint').innerHTML = touch ? '<span><b>Tocca</b> info</span><span><b>Un dito</b> ruota</span><span><b>Due dita</b> zoom e sposta</span>'
      : '<span><b>Clic sinistro</b> info</span><span><b>Tieni premuto sinistro</b> sposta</span><span><b>Tieni premuto destro</b> ruota</span><span><b>Rotella</b> zoom</span>';
  }
  if (V3.root) { V3.scene.remove(V3.root); V3.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
  const bb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  R.surfaces.forEach(s => { for (let k = 0; k < s.xyz.length; k++) { const a = k % 3, v = s.xyz[k]; if (v < bb[a]) bb[a] = v; if (v > bb[a + 3]) bb[a + 3] = v; } });
  const cx = (bb[0] + bb[3]) / 2, cy = (bb[1] + bb[4]) / 2, cz = (bb[2] + bb[5]) / 2, sc = 100 / Math.max(bb[3] - bb[0], bb[4] - bb[1], 1);
  // colore del pacchetto, colore atteso dalle linee guida (Tabelle 2 e 5) e color_tone di ogni geometria
  // senza riga nel CSV, colore mancante o inesistente: tratteggio grigio, cioè "nessun colore". Il fucsia c'è solo in «evidenzia le incoerenze»
  const CMAP = { 'faults.ts': ['main_fault_attributes.csv', 'color_fault', NOCOL], 'horizons.ts': ['main_horizon_attributes.csv', 'color_surface', NOCOL], 'units.ts': ['main_unit_attributes.csv', 'color_unit', NOCOL], 'dem.ts': [null, null, '#c6d99e'] };
  const wrong = new Set(R.sections.flatMap(x => x.items).filter(i => i.kind === 'color').flatMap(i => i.ids || []));
  const colors = s => {
    const map = CMAP[s.file], t = map[0] && R.tables[map[0]], row = t && t.rows.find(r => r.id === s.name), code = row && row[map[1]];
    // why: perché il colore non si conosce
    const nocol = !!map[0] && !hexOf(code), col = nocol ? NOCOL : hexOf(code) || map[2], C = D.carg, why = !map[0] || hexOf(code) ? '' : row ? (code ? `il colore ${code} non esiste` : 'senza colore') : 'senza riga nel CSV';
    // exp: colore atteso; noexp: non si può ricavare; rock: per quel tipo di roccia sono ammessi più colori, se ne mostra uno
    let exp = col, rock = 0;
    if ((wrong.has(s.name) || nocol) && C && row) {
      if (s.file === 'faults.ts') exp = hexOf(C.fault[String(row.type_fault || '').trim().toUpperCase()]) || col;
      else { const a = [row.age_max_surface, row.age_up, row.age_min_surface, row.age_low].map(v => v && C.ages[String(v).trim().toUpperCase()]).find(z => z && z.c); exp = a ? hexOf(a.c) || col : col;
        if (!a && nocol) { const l = String(row.type_lithology_main || '').trim().toUpperCase(), g = C.metamorphicLith.test(l) ? C.metamorphic : C.igneousLith.test(l) ? C.igneous : null; if (g) { rock = g[0]; exp = hexOf(rock) || col; } } }
    }
    const tn = row && /^\d+$/.test(String(row.color_tone || '').trim()) ? Number(row.color_tone) : 100;
    const noexp = nocol ? exp === NOCOL : wrong.has(s.name) && exp === col; if (noexp) exp = NOCOL;
    return { col, exp, rock, noexp, why, nocol, bad: wrong.has(s.name), tone: Math.min(100, tn) };
  };
  const TAB = { 'faults.ts': ['main_fault_attributes.csv', 'name_fault'], 'horizons.ts': ['main_horizon_attributes.csv', 'name_surface'], 'units.ts': ['main_unit_attributes.csv', 'name_unit'] };
  const label = s => { const m = TAB[s.file], t = m && R.tables[m[0]], row = t && t.rows.find(r => r.id === s.name); return (row && row[m[1]]) || ''; };
  const root = new THREE.Group(), groups = {}, meshes = [];
  for (const s of R.surfaces) {
    if (!s.idx.length) continue;
    const few = s.file !== 'units.ts' && s.idx.length / 3 > MAXTRI, v = few ? thin(s) : s, pos = new Float32Array(v.xyz.length);
    for (let k = 0; k < v.xyz.length; k += 3) { pos[k] = (v.xyz[k] - cx) * sc; pos[k + 1] = (v.xyz[k + 2] - cz) * sc; pos[k + 2] = -(v.xyz[k + 1] - cy) * sc; }
    // le unità sono volumi chiusi con spigoli netti: si saldano solo superfici, faglie e DEM
    const w = s.file === 'units.ts' ? null : weld(pos, v.idx);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(w ? w.pos : pos, 3)); g.setIndex(new THREE.BufferAttribute(w ? w.idx : Uint32Array.from(v.idx), 1)); g.computeVertexNormals();
    const dem = s.file === 'dem.ts', cs = colors(s), col = cs.col;
    // Phong: luce calcolata per pixel (Lambert la calcola per vertice e i triangoli grandi sembrano a scaglie);
    // polygonOffset tiene la superficie un filo dietro al reticolo dei triangoli
    const m = new THREE.Mesh(g, new THREE.MeshPhongMaterial({ color: col, specular: 0x181818, shininess: 16, side: THREE.DoubleSide, transparent: dem, opacity: dem ? 0.55 : 1, depthWrite: !dem, polygonOffset: true, polygonOffsetFactor: s.file === 'dem.ts' || s.file === 'horizons.ts' ? 2 : 1, polygonOffsetUnits: BACK[s.file] || 1 }));
    m.userData = { s, few, col, exp: cs.exp, bad: cs.bad, why: cs.why, nocol: cs.nocol, noexp: cs.noexp, rock: cs.rock, hatch: { value: 0 }, tone: cs.tone, dem, label: label(s), k: meshes.length };
    if (cs.nocol || cs.noexp) m.material.onBeforeCompile = sh => { sh.uniforms.uHatch = m.userData.hatch; sh.fragmentShader = 'uniform float uHatch;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nif (uHatch > 0.5 && mod(gl_FragCoord.x + gl_FragCoord.y, 14.0) < 6.0) diffuseColor.rgb *= 0.3;'); };
    m.visible = true; // all'apertura tutto acceso: DEM, faglie, superfici e unità
    meshes.push(m); (groups[s.file] || (groups[s.file] = new THREE.Group())).add(m);
  }
  Object.values(groups).forEach(g => root.add(g)); V3.scene.add(root); V3.root = root; V3.groups = groups; V3.meshes = meshes; V3.sel = V3.hov = null; if ($('#wire').checked) wires(true);
  const ex = Number($('#ex').value); root.scale.y = ex;
  V3.home = () => { const r = 100 * 0.9; V3.camera.position.set(-r * 0.9, r * 0.75, r * 1.1); V3.controls.target.set(0, 0, 0); V3.controls.update(); V3.draw(); };
  V3.home();
  // legenda: un gruppo per file, espandibile, con una casella per ogni geometria
  const NAMES = { 'dem.ts': 'Topografia (DEM)', 'faults.ts': 'Faglie', 'horizons.ts': 'Superfici', 'units.ts': 'Unità' };
  const CHEV = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  $('#layers').innerHTML = `<p class="lg-t">Legenda <span class="mute">· apri un gruppo per accendere o spegnere le singole geometrie</span></p>` + Object.keys(NAMES).filter(f => groups[f]).map(f => {
    const ms = groups[f].children, id = 'lg-' + f.replace('.ts', ''), cols = [...new Set(ms.map(m => m.userData.col))].slice(0, 4);
    const sw = cols[0]; // il campione di colore lo aggiorna paint()
    return `<div class="lg"><div class="lg-h"><button type="button" class="lg-x" aria-expanded="false" aria-controls="${id}" aria-label="Espandi ${NAMES[f]}">${CHEV}</button><label><input type="checkbox" data-g="${f}"><span class="sw" style="background:${sw}"></span>${NAMES[f]} <span class="mute">(${ms.length})</span></label></div>
      <ul class="lg-l" id="${id}" hidden>${ms.map(m => { const u = m.userData; return `<li data-k="${u.k}"><input type="checkbox" data-k="${u.k}" aria-label="Mostra ${esc(u.s.name)}"><span class="sw" style="background:${u.nocol ? HATCH : u.col}"></span><button type="button" class="lg-n" data-sel="${u.k}" title="Seleziona ${esc(u.s.name)}"><span>${esc(u.s.name)}</span>${u.label || u.why ? `<small>${esc([u.label, u.why].filter(Boolean).join(' · '))}</small>` : ''}</button></li>`; }).join('')}</ul></div>`;
  }).join('');
  const nBad = meshes.filter(m => m.userData.bad && !m.userData.why).length;
  const noRow = meshes.filter(m => m.userData.why === 'senza riga nel CSV').length, noCol = meshes.filter(m => m.userData.why).length - noRow, nAttr = meshes.filter(m => !m.userData.dem).length, note = [];
  if (noRow) note.push(`${noRow} ${noRow === 1 ? 'geometria è tratteggiata in grigio: il suo nome nel .ts non corrisponde a nessun ID del CSV, quindi il suo colore non si conosce' : 'geometrie sono tratteggiate in grigio: i loro nomi nei .ts non corrispondono a nessun ID dei CSV, quindi i loro colori non si conoscono'}.`);
  if (noCol) note.push(`${noCol} ${noCol === 1 ? 'geometria è tratteggiata in grigio: il suo colore nel CSV manca o non esiste nella palette delle linee guida, quindi non si può mostrare' : 'geometrie sono tratteggiate in grigio: i loro colori nel CSV mancano o non esistono nella palette delle linee guida, quindi non si possono mostrare'}.`);
  if (nBad) note.push(`${nBad} ${nBad === 1 ? 'geometria ha' : 'geometrie hanno'} un colore diverso da quello delle linee guida.`);
  else if (nAttr > noRow + noCol) note.push(note.length ? 'Gli altri colori sono coerenti con le linee guida.' : 'Tutti i colori sono coerenti con le linee guida.');
  // la nota cambia con la scelta del menu «Colori»
  const nOf = f => meshes.filter(m => f(m.userData)).length, pl = (n, a, b) => `${n} ${n === 1 ? a : b}`, nRock = nOf(u => u.rock), nNo = nOf(u => u.noexp) - noRow, nFx = nOf(u => u.bad || u.why);
  const rocks = [...new Set(meshes.map(m => m.userData.rock).filter(Boolean))];
  V3.note = { pkg: note.join(' '),
    exp: [nRock && `Per ${pl(nRock, 'geometria', 'geometrie')} senza un'età valida il colore dipende dal tipo di roccia e se ne può scegliere uno fra più: ${rocks.map(r => (D.carg.metamorphic.includes(r) ? `${D.carg.metamorphic.join(', ')} per le metamorfiche` : `${D.carg.igneous.join(', ')} per le plutoniche e vulcaniche`) + ` (qui è mostrato ${r})`).join('; ')}.`,
      nNo && `${pl(nNo, 'geometria è tratteggiata', 'geometrie sono tratteggiate')} in grigio: senza un'età valida il colore atteso non si può ricavare.`,
      noRow && `${pl(noRow, 'geometria è tratteggiata', 'geometrie sono tratteggiate')} in grigio: senza la riga nel CSV il colore atteso non si può ricavare.`].filter(Boolean).join(' ') || 'Ogni geometria ha il colore previsto dalle linee guida.',
    diff: nFx ? `${pl(nFx, 'geometria è', 'geometrie sono')} in fucsia: il colore manca, non esiste o non è quello delle linee guida, oppure il nome nel .ts non ha una riga nel CSV. Le altre sono in grigio.` : 'Nessuna incoerenza nei colori.' };
  syncLegend(); showInfo(null); paint();
  requestAnimationFrame(V3.size);
}
// a parità di quota (il tetto di un'unità coincide con la sua superficie e con la topografia) si vede una geometria sola, senza macchie:
// prima le faglie, poi unità, superfici e DEM. I valori spostano indietro la profondità di pochi millesimi della distanza
const BACK = { 'faults.ts': 1, 'units.ts': 20, 'horizons.ts': 90, 'dem.ts': 800 };
const BAD = '#ff2bd6'; // fucsia: solo in «evidenzia le incoerenze»
const NOCOL = '#d5dade', HATCH = 'repeating-linear-gradient(135deg,#d5dade 0 3px,#3f4448 3px 6px)'; // tratteggio: il colore scritto nel CSV non esiste
// colore di un codice della palette: solo numeri interi, come nella verifica («15%» non è 15)
const hexOf = n => n != null && /^\s*\d+(\.0+)?\s*$/.test(n) ? D.colors[String(parseInt(n, 10))] : undefined;
// colori dell'anteprima: del pacchetto, attesi dalle linee guida, o solo le incoerenze; trasparenza da color_tone a richiesta
function paint() {
  if (!V3 || !V3.meshes) return;
  $('#cmodeNote').textContent = V3.note[V3.cmode]; const by = {};
  V3.meshes.forEach(m => {
    const u = m.userData, mt = m.material;
    const c = V3.cmode === 'exp' ? u.exp : V3.cmode === 'diff' ? (u.bad || u.why ? BAD : '#7d8790') : u.col;
    const ht = V3.cmode === 'pkg' ? u.nocol : V3.cmode === 'exp' && u.noexp; u.hatch.value = ht ? 1 : 0;
    u.now = c; u.ht = ht; mt.color.set(c);
    const op = u.dem ? 0.55 : V3.tone ? Math.max(0.12, u.tone / 100) : 1;
    mt.opacity = op; mt.transparent = op < 1; mt.depthWrite = op >= 1; mt.needsUpdate = true;
    const li = $(`#layers li[data-k="${u.k}"] .sw`); if (li) li.style.background = ht ? HATCH : c;
    (by[u.s.file] || (by[u.s.file] = new Set())).add(ht ? HATCH : c);
  });
  // campione del gruppo: i primi colori delle sue geometrie
  for (const [f, s] of Object.entries(by)) {
    const box = $(`#layers input[data-g="${f}"]`), sw = box && box.parentNode.querySelector('.sw'), a = [...s].slice(0, 4).map(c => c === HATCH && s.size > 1 ? NOCOL : c); if (!sw) continue;
    sw.style.background = a.length > 1 ? `linear-gradient(135deg,${a.map((c, i) => `${c} ${i / a.length * 100}% ${(i + 1) / a.length * 100}%`).join(',')})` : a[0];
  }
  if (V3.sel) swInfo(V3.sel.userData);
  V3.draw();
}
// il campione nella scheda ha lo stesso colore che la geometria ha nella vista
function swInfo(u) { $('#info').style.setProperty('--c', u.now); $('#infoSw').style.background = u.ht ? HATCH : u.now; }
// inquadra una geometria mantenendo la direzione della vista
function focusOn(m) {
  if (!V3 || !m) return;
  V3.root.updateMatrixWorld(true); m.geometry.computeBoundingBox();
  const b = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld), c = b.getCenter(new THREE.Vector3()), r = Math.max(b.getSize(new THREE.Vector3()).length() / 2, 6);
  const dir = V3.camera.position.clone().sub(V3.controls.target).normalize();
  V3.controls.target.copy(c); V3.camera.position.copy(c).add(dir.multiplyScalar(r * 2.6)); V3.controls.update(); V3.draw();
}
function syncLegend() {
  if (!V3) return;
  for (const [f, g] of Object.entries(V3.groups)) {
    const box = $(`#layers input[data-g="${f}"]`); if (!box) continue;
    const on = g.children.filter(m => m.visible).length;
    box.checked = on === g.children.length; box.indeterminate = on > 0 && on < g.children.length;
  }
  V3.meshes.forEach(m => { const li = $(`#layers li[data-k="${m.userData.k}"]`); if (!li) return; li.querySelector('input').checked = m.visible; li.classList.toggle('on', m === V3.sel); });
}
// scheda degli attributi, ancorata a destra nell'anteprima: non copre la legenda e resta nello stesso posto
function showInfo(m) {
  const box = $('#info');
  if (!m) { box.hidden = true; return; }
  const u = m.userData, s = u.s, t = { 'faults.ts': 'main_fault_attributes.csv', 'horizons.ts': 'main_horizon_attributes.csv', 'units.ts': 'main_unit_attributes.csv' }[s.file];
  const row = t && state.R.tables[t] && state.R.tables[t].rows.find(x => x.id === s.name);
  const val = (k, v) => {
    if (v === undefined || v === '') return '<span class="mute">–</span>';
    const hex = /^color_(fault|surface|unit)$/.test(k) && hexOf(v);
    if (hex) return `<span class="sw" style="background:${esc(hex)};margin-right:6px;vertical-align:-2px"></span>${esc(v)} <small>${esc(hex)}</small>`;
    const L = D.labels[v], it = glossTerm(v); return L && L[0] ? `${esc(v)}<small>${it ? glossLink(it) + ' · ' : ''}${esc(L[0])}</small>` : esc(v);
  };
  swInfo(u);
  $('#infoT').innerHTML = `<b>${esc(s.name)}</b><span>${u.label ? esc(u.label) + ' · ' : ''}${esc(s.file)}, ${(s.idx.length / 3).toLocaleString('it-IT')} triangoli${u.few ? ' (qui sfoltiti per la vista 3D; le verifiche usano quelli completi)' : ''}</span>`;
  // problemi di questo oggetto, presi dalla verifica
  const probs = state.R.sections.flatMap(x => x.items).filter(i => i.level !== 'ok' && ((i.ids || []).includes(s.name) || (i.msg.match(OBJ_RE) || []).includes(s.name)));
  const pb = probs.length ? `<div class="iprob"><b>${probs.length} ${probs.length === 1 ? 'problema' : 'problemi'}</b><ul>${probs.slice(0, 4).map(i => `<li class="${i.level}">${esc(i.msg.length > 160 ? i.msg.slice(0, 157) + '…' : i.msg)}</li>`).join('')}</ul>${(u.bad || u.nocol) && !u.noexp && !u.rock && u.exp !== u.col ? `<p>Colore atteso: <span class="sw" style="background:${esc(u.exp)};vertical-align:-2px"></span> ${esc(u.exp)}</p>` : ''}</div>` : '';
  $('#pick').innerHTML = pb + (row ? `<table>${Object.entries(row).filter(([k]) => k !== '_line' && k !== 'id').map(([k, v]) => `<tr><td>${esc(k)}</td><td>${val(k, v)}</td></tr>`).join('')}</table>` : `<p class="mute" style="margin:6px 0">${t ? 'Nessuna riga con questo ID in ' + esc(t) + '.' : 'La topografia non ha attributi.'}</p>`);
  box.hidden = false; $('#pick').scrollTop = 0;
}
$('#infoFit').addEventListener('click', () => V3 && V3.sel && focusOn(V3.sel));
$('#infoX').addEventListener('click', () => V3 && select(null));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && V3 && V3.sel && !$('#vista').hidden) select(null); });
const glow = m => { if (m) m.material.emissive.setHex(m === V3.sel ? 0x553300 : m === V3.hov ? 0x1d4152 : 0); };
function select(m) {
  const old = V3.sel; V3.sel = m || null; glow(old);
  if (m) {
    m.visible = true; glow(m);
    const li = $(`#layers li[data-k="${m.userData.k}"]`), ul = li && li.parentNode;
    if (ul && ul.hidden) { ul.hidden = false; const x = ul.previousElementSibling.querySelector('.lg-x'); if (x) x.setAttribute('aria-expanded', 'true'); }
    if (li) li.scrollIntoView({ block: 'nearest' });
  }
  syncLegend(); showInfo(V3.sel); V3.draw();
}
function hitAt(e) {
  const r = V3.renderer.domElement.getBoundingClientRect(), p = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  V3.ray.setFromCamera(p, V3.camera);
  // stesso ordine della vista: lo scarto di BACK, con il piano vicino all'1% della distanza e 24 bit di profondità, vale BACK / 168000 della distanza
  let best = null, min = Infinity;
  for (const h of V3.ray.intersectObjects(V3.meshes.filter(o => o.visible), false)) { const d = h.distance * (1 + (BACK[h.object.userData.s.file] || 1) / 168000); if (d < min) { min = d; best = h.object; } }
  return best;
}
function pickAt(e) { const m = hitAt(e); select(m && m === V3.sel ? null : m); }
// passaggio del mouse: evidenzia la geometria e mostra il nome
function hover() {
  V3.raf = 0;
  const e = V3.mv, m = e ? hitAt(e) : null, tip = $('#tip');
  if (m !== V3.hov) { const old = V3.hov; V3.hov = m; glow(old); glow(m); V3.draw(); }
  if (!m) { tip.hidden = true; return; }
  const r = $('#stage').getBoundingClientRect(), u = m.userData;
  tip.innerHTML = `<b>${esc(u.s.name)}</b>${u.label ? ' · ' + esc(u.label) : ''}`;
  tip.style.left = Math.min(e.clientX - r.left + 14, r.width - 200) + 'px'; tip.style.top = (e.clientY - r.top) + 'px'; tip.hidden = false;
}
$('#cmode').addEventListener('change', e => { if (V3) { V3.cmode = e.target.value; paint(); } });
$('#tone').addEventListener('change', e => { if (V3) { V3.tone = e.target.checked; paint(); } });
$('#layers').addEventListener('change', e => {
  if (!V3) return; const t = e.target;
  if (t.dataset.g) V3.groups[t.dataset.g].children.forEach(m => { m.visible = t.checked; });
  else if (t.dataset.k) V3.meshes[t.dataset.k].visible = t.checked;
  if (V3.sel && !V3.sel.visible) select(null); else { syncLegend(); V3.draw(); }
});
$('#layers').addEventListener('click', e => {
  const x = e.target.closest('.lg-x');
  if (x) { const open = x.getAttribute('aria-expanded') !== 'true'; x.setAttribute('aria-expanded', open); x.setAttribute('aria-label', (open ? 'Chiudi ' : 'Espandi ') + x.getAttribute('aria-label').replace(/^\S+ /, '')); document.getElementById(x.getAttribute('aria-controls')).hidden = !open; return; }
  const s = e.target.closest('[data-sel]'); if (s && V3) { const m = V3.meshes[s.dataset.sel]; select(V3.sel === m ? null : m); }
});
$('#ex').addEventListener('input', e => { $('#exv').textContent = e.target.value + '×'; if (V3 && V3.root) { V3.root.scale.y = Number(e.target.value); V3.draw(); } });
$('#reset3d').addEventListener('click', () => V3 && V3.home());
$('#wire').addEventListener('change', e => wires(e.target.checked));

/* ---------- template vuoto e versione offline ---------- */
{
  const T = G.templates();
  // versione offline: lo zip si costruisce dai file della pagina stessa, così è sempre aggiornato
  const APP_FILES = ['index.html', 'app.js', 'engine.js', 'example.js', 'data/domains.js', 'data/carg.js', 'data/glossario.js', 'guida.js', 'img/geoit3d.svg', 'img/carg.svg', 'img/ispra.svg','vendor/jszip.min.js', 'vendor/three.min.js', 'vendor/OrbitControls.js', 'fonts/TitilliumWeb-Regular.woff2', 'fonts/TitilliumWeb-SemiBold.woff2', 'fonts/TitilliumWeb-Bold.woff2', 'fonts/OFL.txt'];
  if (location.protocol === 'file:') { const o = $('#offline'); if (o) o.hidden = true; const l = document.querySelector('footer .offl'); if (l) l.hidden = true; }
  $('#dlApp').addEventListener('click', async e => {
    if (!window.JSZip) return;
    const b = e.currentTarget; b.disabled = true;
    try {
      const z = new JSZip();
      for (const f of APP_FILES) { const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw new Error(f); z.file('geoit3d-check/' + f, await r.arrayBuffer()); }
      z.file('geoit3d-check/LEGGIMI.txt', 'Geo-IT3D Model Check, versione offline.\nApri index.html con un doppio clic: funziona senza connessione e i file restano sul tuo computer.\n');
      await save('geoit3d-check.zip', await z.generateAsync({ type: 'blob' }));
    } catch (err) { console.warn(err); toast('Download non riuscito: riprova.'); }
    b.disabled = false;
  });
  $('#dlTpl').addEventListener('click', async () => { if (!window.JSZip) return; const z = new JSZip(); for (const [n, t] of Object.entries(T)) z.file(n, t); z.file('LEGGIMI.txt', 'Template vuoto di un modello per Geo-IT3D (Geo-IT3D Model Check).\nCompila i 6 CSV e descriptor.json e aggiungi dem.ts, faults.ts, horizons.ts e units.ts esportati in GOCAD TSurf, in EPSG 6708.\nCodifica UTF-8, fine riga LF, separatore virgola.\nPrima della consegna togli questo file: lo ZIP deve contenere solo gli 11 file del pacchetto, nella radice.\n'); save('template_modello_geoit3d.zip', await z.generateAsync({ type: 'blob' })); });
}

/* ---------- ricerca codici ---------- */
function initCodes() {
  const F = { type_fault: 'Tipo di faglia', type_contact: 'Tipo di contatto', type_unit: 'Tipo di unità', evaluation_method: 'Metodo di valutazione', observation_method: 'Metodo di osservazione', age_up: 'Età (age_up, age_low, age_min/max_surface)', type_lithology_main: 'Litologia (main e sec)', type_event_process: 'Processo (evento)', type_event_environment: 'Ambiente (evento)', color_surface: 'Colori (color_surface, color_unit)', color_fault: 'Colori delle faglie (color_fault)' };
  const sel = $('#cField'), q = $('#cQ');
  sel.innerHTML = '<option value="*">Tutti i campi</option>' + Object.entries(F).map(([k, v]) => `<option value="${k}">${esc(v)} (${D.domains[k].length})</option>`).join('');
  const draw = () => {
    const s = q.value.trim().toLowerCase(), k = sel.value, rows = [];
    for (const f of k === '*' ? Object.keys(F) : [k]) for (const c of D.domains[f]) {
      const col = f.startsWith('color'), L = D.labels[c] || ['', ''], C = D.carg;
      // età: rango e colore della Tabella 2; tipi di faglia: colore della Tabella 5
      const sw = n => n && D.colors[n] ? ` · colore <span class="sw" style="background:${esc(D.colors[n])};vertical-align:-2px"></span> ${n}` : '';
      const a = C && f === 'age_up' && C.ages[c], fc = C && f === 'type_fault' && C.fault[c];
      const inh = a && !a.c ? Object.entries(C.ages).filter(([, x]) => x.c && x.b >= a.b && x.t <= a.t).sort((p, q) => (p[1].b - p[1].t) - (q[1].b - q[1].t))[0] : null;
      // le età senza colore restano valide nei campi delle età (age_up, age_low, age_min/max_surface): il colore è un campo a parte
      const nocol = a && !a.c ? (inh ? `<br><small class="mute">valida nei campi delle età; la Tabella 2 non le dà un colore proprio: in color_unit e color_surface usa quello di ${esc(inh[0])} ${esc((D.labels[inh[0]] || [''])[0])}${sw(inh[1].c)}</small>` : '<br><small class="mute">valida nei campi delle età; la Tabella 2 non ha un colore per questa età, che comprende più periodi o appartiene al Precambriano: in color_unit e color_surface usa il colore dell\'età più precisa che conosci o quello del tipo di roccia</small>') : '';
      const more = a ? `<br><small class="mute">${esc(C.rankName[a.r[0]] || '')}${a.r === 'OA' ? ' ed età-piano' : ''}${sw(a.c)}</small>` + nocol : fc ? `<br><small class="mute">${esc(C.kinematics[fc])}${sw(fc)}</small>` : '';
      const it = glossTerm(c); rows.push([c, (it ? `<b>${esc(it)}</b> · ` : '') + (col ? `<span class="sw" style="background:${esc(D.colors[c] || '#fff')};margin-right:8px;vertical-align:-2px"></span>${esc(D.colors[c] || '')}` : esc(L[0])) + more, L[1], (c + ' ' + (col ? D.colors[c] : L[0]) + ' ' + (it || '')).toLowerCase(), F[f], it]);
    }
    const seen = new Set(), uniq = rows.filter(r => { const key = r[0] + r[4]; if (seen.has(key)) return false; seen.add(key); return true; });
    const hit = s ? uniq.filter(r => r[3].includes(s)) : uniq, show = hit.slice(0, 250);
    $('#cInfo').textContent = hit.length + (hit.length === 1 ? ' codice' : ' codici') + (hit.length > 250 ? ', ne mostro 250: affina la ricerca' : '');
    $('#cRows').innerHTML = show.length ? show.map(r => `<tr><td>${esc(r[0])}</td><td>${r[1]}${k === '*' ? `<br><small class="mute">${esc(r[4])}</small>` : ''}</td><td>${r[5] ? glossLink(r[5], 'glossario') : ''}${r[5] && /^https?:\/\//.test(r[2]) ? ' · ' : ''}${/^https?:\/\//.test(r[2]) ? `<a href="${esc(r[2])}">vocabolario</a>` : r[5] ? '' : '<span class="mute">–</span>'}</td></tr>`).join('') : '<tr><td colspan="3">Nessun codice trovato. Prova con un altro termine, in italiano o in inglese.</td></tr>';
  };
  sel.addEventListener('change', draw); q.addEventListener('input', draw); draw();
}

/* ---------- navigazione ---------- */
// la voce del menu segue la sezione che si sta leggendo; esito e anteprima appartengono a "Verifica"
{
  const links = [...document.querySelectorAll('header.top nav a')], top = $('#toTop');
  const owner = { esito: 'verifica', vista: 'verifica' };
  let tick = 0;
  const sync = () => {
    tick = 0;
    const y = 110, secs = [...document.querySelectorAll('main > section[id]')].filter(s => !s.hidden);
    let cur = secs[0] && secs[0].id;
    for (const s of secs) if (s.getBoundingClientRect().top <= y) cur = s.id;
    // in fondo alla pagina vale l'ultima sezione
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4 && secs.length) cur = secs[secs.length - 1].id;
    const id = owner[cur] || cur;
    links.forEach(a => a.toggleAttribute('aria-current', a.getAttribute('href') === '#' + id));
    if (top) top.hidden = scrollY < 600;
  };
  addEventListener('scroll', () => { if (!tick) tick = requestAnimationFrame(sync); }, { passive: true });
  addEventListener('resize', sync); addEventListener('hashchange', sync); sync();
  if (top) top.addEventListener('click', () => { scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); $('.brand').focus({ preventScroll: true }); });
  const an = $('#anno'); if (an) an.textContent = new Date().getFullYear();
}
}
