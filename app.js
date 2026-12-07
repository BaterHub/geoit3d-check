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
  hide() { clearTimeout(this.h); this.h = setTimeout(() => { this.el.hidden = true; }, 600); }
};
const fmtMB = n => (n / 1048576).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + ' MB';
const size = n => n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' kB' : fmtMB(n);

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
const copy = t => navigator.clipboard ? navigator.clipboard.writeText(t).then(() => toast('Verbale copiato'), () => toast('Copia non riuscita')) : toast('Copia non disponibile');

/* ---------- caricamento dati di riferimento ---------- */
// window.GEO_DOMAINS arriva da data/domains.js, così la pagina funziona anche aperta con doppio clic (file://)
const ready = (window.GEO_DOMAINS ? Promise.resolve(window.GEO_DOMAINS) : Promise.reject(new Error('domains.js mancante')))
  .then(j => { D = j; initCodes(); return j; })
  .catch(() => { toast('Non riesco a caricare le codelist: ricarica la pagina.'); });

/* ---------- lettura file ---------- */
async function readEntries(items) {
  const out = [];
  const walk = (entry, path) => new Promise(res => {
    if (entry.isFile) entry.file(f => { f.relPath = path + f.name; out.push(f); res(); }, () => res());
    else if (entry.isDirectory) { const r = entry.createReader(), all = []; const next = () => r.readEntries(es => { if (!es.length) Promise.all(all.map(e => walk(e, path + entry.name + '/'))).then(res); else { all.push(...es); next(); } }, () => res()); next(); }
    else res();
  });
  await Promise.all([...items].map(it => it.webkitGetAsEntry && it.webkitGetAsEntry()).filter(Boolean).map(e => walk(e, '')));
  return out;
}
const readBytes = (f, on) => new Promise((res, rej) => {
  const r = new FileReader();
  r.onprogress = e => on(e.loaded); r.onload = () => res(new Uint8Array(r.result)); r.onerror = () => rej(r.error || new Error('lettura non riuscita: ' + f.name));
  r.readAsArrayBuffer(f);
});
// lettura con avanzamento: 0-80% per i byte letti (0-55% se c'è uno ZIP, poi 55-80% per l'estrazione)
async function toInput(fileList) {
  const out = [], list = [...fileList], tot = list.reduce((s, f) => s + f.size, 0) || 1, hasZip = list.some(f => /\.zip$/i.test(f.name)), end = hasZip ? 55 : 80;
  let name = '', done = 0;
  for (const [k, f] of list.entries()) {
    const path = f.relPath || f.webkitRelativePath || f.name, lab = list.length > 1 ? `Lettura dei file: ${k + 1} di ${list.length}` : `Lettura di ${f.name}`;
    const bytes = await readBytes(f, l => prog.set((done + l) / tot * end, `${lab} · ${fmtMB(done + l)} di ${fmtMB(tot)}`));
    done += f.size; prog.set(done / tot * end);
    if (/\.zip$/i.test(f.name)) {
      if (!window.JSZip) { toast('Lettura ZIP non disponibile: carica i file singoli.'); continue; }
      prog.set(end, `Apertura di ${f.name}…`); await frame();
      const z = await JSZip.loadAsync(bytes); name = name || f.name.replace(/\.zip$/i, '');
      const ents = Object.values(z.files).filter(e => !e.dir);
      for (const [i, e] of ents.entries()) {
        prog.set(end + i / ents.length * (80 - end), `Estrazione dallo ZIP: ${i + 1} di ${ents.length} · ${G.base(e.name)}`);
        out.push({ path: e.name, bytes: await e.async('uint8array') });
      }
    } else { out.push({ path, bytes }); if (!name && path.includes('/')) name = path.split('/')[0]; }
  }
  return { files: out, name: name || 'pacchetto' };
}
const busy = on => { $('#drop').classList.toggle('loading', on); document.querySelectorAll('#drop button, #pkg button, #pkg select').forEach(b => { b.disabled = on; }); };
async function run(input, name, opt = {}) {
  await ready; if (!D) { prog.hide(); return; }
  busy(true);
  prog.set(Math.max(prog.now, 80), 'Verifica delle regole…'); await frame();
  try {
    const R = G.validate(input, D), F = G.fix(input, R);
    state = { input, name, R, F, date: new Date() };
    filter = R.stats.err ? 'err' : 'all';
    render();
    $('#esito').hidden = false;
    prog.set(94, 'Preparazione dell\'anteprima 3D…'); await frame();
    try { build3d(); } catch (e) { console.warn(e); no3d(); }
    prog.set(100, 'Fatto');
    if (!opt.keep) $('#esito').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  } catch (e) { console.error(e); toast('Errore durante la verifica: ' + e.message); }
  busy(false); prog.hide();
}
// opt.add: i file si aggiungono al pacchetto già caricato (quelli con lo stesso nome vengono sostituiti); opt.as: nome da dare al file
async function pick(files, opt = {}) {
  if (!files.length) return;
  prog.show(opt.add ? $('#pkgProg') : $('#drop')); busy(true);
  let r;
  try { r = await toInput(files); } catch (e) { console.error(e); toast('Errore durante la lettura: ' + e.message); busy(false); prog.hide(); return; }
  if (!r.files.length) { toast('Nessun file letto.'); busy(false); prog.hide(); return; }
  let input = r.files, name = r.name;
  if (opt.add && state) {
    if (opt.as && input.length === 1) input[0].path = opt.as;
    const nuovi = new Set(input.map(f => G.base(f.path)));
    input = state.input.filter(f => !nuovi.has(G.base(f.path))).concat(input); name = state.name;
    if (opt.as && input.length) toast(`Aggiunto ${opt.as}: verifica ripetuta`);
  }
  run(input, name, { keep: !!opt.add });
}
const redo = input => { prog.show($('#pkgProg')); run(input, state.name, { keep: true }); };
$('#inZip').addEventListener('change', e => { pick([...e.target.files]); e.target.value = ''; });
$('#inDir').addEventListener('change', e => { pick([...e.target.files]); e.target.value = ''; });
$('#demo').addEventListener('click', () => { prog.show($('#drop')); run(window.GeoExample.build(), 'DEMO (esempio con 6 errori voluti)'); });
{
  const d = $('#drop');
  ['dragenter', 'dragover'].forEach(t => d.addEventListener(t, e => { e.preventDefault(); d.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => d.addEventListener(t, e => { e.preventDefault(); d.classList.remove('over'); }));
  d.addEventListener('drop', async e => { const it = e.dataTransfer.items; const files = it && it.length && it[0].webkitGetAsEntry ? await readEntries(it) : [...e.dataTransfer.files]; pick(files); });
}

/* ---------- esito ---------- */
const SEC_SHORT = { file: 'Presente', codifica: 'Codifica', struttura: 'Struttura', numeri: 'Numeri', booleani: 'Vero/falso', id: 'ID', codici: 'Codici', gocad: 'GOCAD', descriptor: 'Metadati' };
const ICON = { ok: '✓', warn: '!', err: '✕' };
function render() {
  const { R, F, name } = state, st = R.stats;
  const V = { ok: ['Pronto per Geo-IT3D', 'Nessun errore e nessun avviso.', 'var(--ok)'], warn: ['Pronto, con avvisi', 'Nessun errore: gli avvisi sono ammessi, ma vale la pena leggerli.', 'var(--warn)'], err: [`${st.err} ${st.err === 1 ? 'errore' : 'errori'} da correggere`, '', 'var(--err)'] }[R.verdict];
  const nFix = R.sections.flatMap(s => s.items).filter(i => i.fix && i.level !== 'ok').length;
  if (R.verdict === 'err') V[1] = nFix ? `${nFix} ${nFix === 1 ? 'si corregge' : 'si correggono'} in automatico: scarica il pacchetto corretto e verifica di nuovo.` : 'Le correzioni vanno fatte a mano: ogni voce dice dove e come.';
  $('#vhead').style.setProperty('--c', V[2]);
  $('#vhead').innerHTML = `<p class="mute">${esc(name)} · ${state.input.length} file letti</p><h2>${esc(V[0])}</h2><p>${esc(V[1])}</p>`;
  const C = [['err', 'Errori', st.err, 'var(--err)', 'var(--errb)'], ['warn', 'Avvisi', st.warn, 'var(--warn)', 'var(--warnb)'], ['ok', 'Superate', st.ok, 'var(--ok)', 'var(--okb)']];
  $('#counts').innerHTML = C.map(c => `<button type="button" data-f="${c[0]}" aria-pressed="${filter === c[0]}" style="--c:${c[3]};--b:${c[4]}"><b>${c[2]}</b>${c[1]}</button>`).join('');
  $('#fixlog').innerHTML = F.log.length ? F.log.map(l => `<li>${esc(l)}</li>`).join('') : '<li>Nessuna correzione automatica disponibile per questo pacchetto.</li>';
  $('#dlFix').disabled = !F.log.length;
  // matrice
  const cols = Object.keys(SEC_SHORT);
  $('#matrix').innerHTML = `<table><thead><tr><th>File</th>${cols.map(c => `<th>${SEC_SHORT[c]}</th>`).join('')}</tr></thead><tbody>${G.REQUIRED.map(f => `<tr><td>${esc(f)}</td>${cols.map(c => { const v = R.files[f] && R.files[f][c]; return `<td>${v ? `<a href="#s-${c}" data-open="${c}" aria-label="${SEC_SHORT[c]}: ${v === 'ok' ? 'superata' : v === 'warn' ? 'avvisi' : 'errori'}"><span class="dot ${v}">${ICON[v]}</span></a>` : '<span class="dot na">·</span>'}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`;
  renderPkg();
  renderSecs();
}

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
  const missing = G.REQUIRED.filter(r => !have[r]), others = Object.keys(have).filter(n => !G.REQUIRED.includes(n));
  const used = new Set(Object.values(have));
  const miss = missing.map(r => {
    const sug = suggest(r, others, missing);
    return `<li><span class="dot err">${ICON.err}</span><div><b><code>${esc(r)}</code> non trovato</b>${sug.length ? `<br><span class="mute">Fra i file caricati c'è un nome simile: con un clic lo rinomino e ripeto la verifica.</span>` : ''}
      <div class="pk-act">${sug.map(o => `<button class="btn sm main" type="button" data-ren="${esc(o)}" data-to="${esc(r)}">Usa ${esc(o)}</button>`).join('')}
      ${others.length ? `<select data-to="${esc(r)}" aria-label="Scegli il file da usare come ${esc(r)}"><option value="">Scegli fra i file caricati…</option>${others.map(o => `<option value="${esc(o)}">${esc(o)}</option>`).join('')}</select>` : ''}
      <button class="btn sm" type="button" data-add="${esc(r)}">Carica ${esc(r)}</button></div></div></li>`;
  }).join('');
  const rows = input.map((f, i) => {
    const b = G.base(f.path);
    const st = ignored(f.path) ? ['na', 'ignorato'] : !used.has(f) ? ['warn', 'doppione, non usato'] : G.REQUIRED.includes(b) ? ['ok', 'riconosciuto'] : ['warn', 'non previsto'];
    const ren = st[1] === 'non previsto' && missing.length ? `<select data-ren-i="${i}" aria-label="Rinomina ${esc(b)}"><option value="">Rinomina in…</option>${missing.map(m => `<option value="${esc(m)}">${esc(m)}</option>`).join('')}</select>` : '';
    return `<tr><td>${esc(f.path)}</td><td>${size(f.bytes.length)}</td><td><span class="st ${st[0]}">${st[1]}</span></td><td><span class="pk-row">${ren}<button class="btn sm" type="button" data-del="${i}" aria-label="Togli ${esc(f.path)}">Togli</button></span></td></tr>`;
  }).join('');
  const n = missing.length;
  $('#pkg').innerHTML = `<details class="sec pk" ${n ? 'open' : ''}><summary><span class="dot ${n ? 'err' : 'ok'}">${n ? ICON.err : ICON.ok}</span><div><h3>${n ? `${n === 1 ? 'Manca 1 file' : `Mancano ${n} file`} su ${G.REQUIRED.length}` : `File del pacchetto: tutti gli ${G.REQUIRED.length} presenti`}</h3><span class="mute">${input.length} file caricati${others.length ? `, ${others.length} non previsti` : ''}. Puoi aggiungere, rinominare o togliere file: la verifica riparte da sola.</span></div><span class="pk-open">${n ? '' : 'Rivedi'}</span></summary>
    <div class="pk-in">${n ? `<ul class="items pk-miss">${miss}</ul>` : ''}
    <h4>File caricati</h4>
    <div class="tbl pk-tbl"><table><thead><tr><th>File</th><th>Dimensione</th><th>Stato</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="pk-act"><button class="btn sm" type="button" data-add="">Aggiungi altri file</button><span class="mute">anche uno ZIP o più file insieme; un file con lo stesso nome sostituisce quello caricato</span></p></div></details>`;
}
let addAs = '';
const renameAt = (i, to) => { const input = state.input.map((f, k) => k === i ? { path: f.path.replace(/[^\\/]*$/, '') + to, bytes: f.bytes } : f); toast(`${G.base(state.input[i].path)} → ${to}: verifica ripetuta`); redo(input); };
const renameBase = (from, to) => { const i = state.input.findIndex(f => !ignored(f.path) && G.base(f.path) === from); if (i >= 0) renameAt(i, to); };
$('#pkgWrap').addEventListener('click', e => {
  if (!state) return;
  const r = e.target.closest('[data-ren]'); if (r) { renameBase(r.dataset.ren, r.dataset.to); return; }
  const d = e.target.closest('[data-del]'); if (d) { const i = Number(d.dataset.del), p = state.input[i].path; toast(`Tolto ${G.base(p)}: verifica ripetuta`); redo(state.input.filter((_, k) => k !== i)); return; }
  const a = e.target.closest('[data-add]'); if (a) { addAs = a.dataset.add; const inp = $('#inAdd'); inp.multiple = !addAs; inp.accept = addAs ? extOf(addAs) + ',.zip' : '.zip,.csv,.ts,.json'; inp.click(); }
});
$('#pkgWrap').addEventListener('change', e => {
  if (!state || !e.target.value) return;
  if (e.target.dataset.to) renameBase(e.target.value, e.target.dataset.to);
  else if (e.target.dataset.renI) renameAt(Number(e.target.dataset.renI), e.target.value);
});
$('#inAdd').addEventListener('change', e => { pick([...e.target.files], { add: true, as: addAs }); e.target.value = ''; });
function renderSecs() {
  const { R } = state;
  $('#filt').innerHTML = `<span class="mute">Mostra:</span>` + [['all', 'Tutto'], ['err', 'Solo errori'], ['warn', 'Solo avvisi'], ['ok', 'Solo superate']].map(f => `<button class="btn" type="button" data-f="${f[0]}" aria-pressed="${filter === f[0]}">${f[1]}</button>`).join('');
  document.querySelectorAll('#counts button').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === filter));
  $('#secs').innerHTML = R.sections.filter(s => filter === 'all' || s.items.some(i => i.level === filter)).map(s => {
    const n = { err: 0, warn: 0, ok: 0 }; s.items.forEach(i => n[i.level]++);
    const items = s.items.filter(i => filter === 'all' || i.level === filter);
    return `<details class="sec" id="s-${s.id}" ${n.err && filter !== 'ok' ? 'open' : ''}><summary><span class="dot ${n.err ? 'err' : n.warn ? 'warn' : s.items.length ? 'ok' : 'na'}">${n.err ? ICON.err : n.warn ? ICON.warn : s.items.length ? ICON.ok : '·'}</span><div><h3>${esc(s.title)}</h3><span class="mute">${esc(s.desc)}</span></div><span class="tally">${n.err ? `<i class="e">${n.err}</i>` : ''}${n.warn ? `<i class="w">${n.warn}</i>` : ''}${n.ok ? `<i class="o">${n.ok}</i>` : ''}</span></summary><ul class="items">${items.length ? items.map(i => `<li><span class="dot ${i.level}">${ICON[i.level]}</span><div>${i.file ? `<span class="f">${esc(i.file)}</span><br>` : ''}${esc(i.msg)}${i.extra ? '<span class="tag">verifica aggiuntiva</span>' : ''}${i.fix ? `<span class="fx">${i.fix.guess ? 'correzione proposta' : 'si corregge in automatico'}</span>` : ''}</div></li>`).join('') : '<li><span></span><span class="mute">Niente da mostrare con questo filtro.</span></li>'}</ul></details>`;
  }).join('');
}
document.addEventListener('click', e => {
  const f = e.target.closest('[data-f]'); if (f && state) { filter = f.dataset.f === filter && f.closest('#counts') ? 'all' : f.dataset.f; renderSecs(); return; }
  const o = e.target.closest('[data-open]'); if (o) { e.preventDefault(); if (filter !== 'all') { filter = 'all'; renderSecs(); } const d = document.getElementById('s-' + o.dataset.open); if (d) { d.open = true; d.scrollIntoView(); } }
});
$('#dlRep').addEventListener('click', () => state && save(`verifica_${slug(state.name)}.txt`, G.report(state.R, meta())));
$('#cpRep').addEventListener('click', () => state && copy(G.report(state.R, meta())));
$('#again').addEventListener('click', () => { $('#esito').hidden = true; $('#vista').hidden = true; window.scrollTo(0, 0); });
$('#dlFix').addEventListener('click', async () => {
  if (!state || !window.JSZip) return; const z = new JSZip(), base = slug(state.name) + '_corretto/';
  for (const [n, b] of Object.entries(state.F.files)) z.file(base + n, b);
  z.file(base + 'CORREZIONI.txt', 'Correzioni applicate da Geo-IT3D Check il ' + state.date.toLocaleString('it-IT') + ':\n\n' + state.F.log.map(l => '- ' + l).join('\n') + '\n\nControlla le correzioni proposte (codici) e verifica di nuovo il pacchetto.\n');
  save(slug(state.name) + '_corretto.zip', await z.generateAsync({ type: 'blob' }));
});
const slug = s => String(s).replace(/\s*\(.*\)$/, '').replace(/[^\w.-]+/g, '_').slice(0, 60) || 'pacchetto';
const meta = () => ({ name: state.name, date: state.date.toLocaleString('it-IT') });

/* ---------- anteprima 3D ---------- */
let V3 = null;
const no3d = () => { const st = $('#stage'); if (!st.querySelector('.nolib')) st.insertAdjacentHTML('beforeend', '<div class="nolib">L\'anteprima 3D ha bisogno di WebGL, che in questo browser non è attivo. Le verifiche sono comunque complete.</div>'); $('#vista').hidden = false; };
function build3d() {
  const { R } = state;
  $('#vista').hidden = !R.surfaces.length; if (!R.surfaces.length) return;
  const stage = $('#stage');
  if (!window.THREE || !THREE.OrbitControls) { no3d(); return; }
  if (!V3) {
    const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(Math.min(2, devicePixelRatio)); stage.prepend(renderer.domElement);
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, 0.1, 5000);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 0.85)); const sun = new THREE.DirectionalLight(0xffffff, 0.75); sun.position.set(-60, 120, 80); scene.add(sun);
    const controls = new THREE.OrbitControls(camera, renderer.domElement); controls.enableDamping = false;
    const draw = () => renderer.render(scene, camera); controls.addEventListener('change', draw);
    const size = () => { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); draw(); };
    const ro = new ResizeObserver(size); ro.observe(stage);
    let down = null; renderer.domElement.addEventListener('pointerdown', e => down = [e.clientX, e.clientY]);
    renderer.domElement.addEventListener('pointerup', e => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return; pickAt(e); });
    renderer.domElement.addEventListener('pointermove', e => { if (V3.mode !== 'sel' || e.buttons) return; V3.mv = e; if (!V3.raf) V3.raf = requestAnimationFrame(hover); });
    renderer.domElement.addEventListener('pointerleave', () => { V3.mv = null; hover(); });
    V3 = { renderer, scene, camera, controls, draw, size, root: null, groups: {}, ray: new THREE.Raycaster() };
  }
  if (V3.root) { V3.scene.remove(V3.root); V3.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
  const bb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  R.surfaces.forEach(s => { for (let k = 0; k < s.xyz.length; k++) { const a = k % 3, v = s.xyz[k]; if (v < bb[a]) bb[a] = v; if (v > bb[a + 3]) bb[a + 3] = v; } });
  const cx = (bb[0] + bb[3]) / 2, cy = (bb[1] + bb[4]) / 2, cz = (bb[2] + bb[5]) / 2, sc = 100 / Math.max(bb[3] - bb[0], bb[4] - bb[1], 1);
  const color = s => {
    const map = { 'faults.ts': ['main_fault_attributes.csv', 'color_fault', '#eb6a3a'], 'horizons.ts': ['main_horizon_attributes.csv', 'color_surface', '#d9b991'], 'units.ts': ['main_unit_attributes.csv', 'color_unit', '#b0d5e5'], 'dem.ts': [null, null, '#c6d99e'] }[s.file];
    const t = map[0] && R.tables[map[0]], row = t && t.rows.find(r => r.id === s.name), code = row && row[map[1]];
    return (code && D.colors[String(parseInt(code, 10))]) || map[2];
  };
  const TAB = { 'faults.ts': ['main_fault_attributes.csv', 'name_fault'], 'horizons.ts': ['main_horizon_attributes.csv', 'name_surface'], 'units.ts': ['main_unit_attributes.csv', 'name_unit'] };
  const label = s => { const m = TAB[s.file], t = m && R.tables[m[0]], row = t && t.rows.find(r => r.id === s.name); return (row && row[m[1]]) || ''; };
  const root = new THREE.Group(), groups = {}, meshes = [];
  for (const s of R.surfaces) {
    if (!s.idx.length) continue;
    const pos = new Float32Array(s.xyz.length);
    for (let k = 0; k < s.xyz.length; k += 3) { pos[k] = (s.xyz[k] - cx) * sc; pos[k + 1] = (s.xyz[k + 2] - cz) * sc; pos[k + 2] = -(s.xyz[k + 1] - cy) * sc; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(s.idx.length > 65535 * 3 ? new THREE.Uint32BufferAttribute(s.idx, 1) : s.idx); g.computeVertexNormals();
    const dem = s.file === 'dem.ts', col = color(s);
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: col, side: THREE.DoubleSide, transparent: dem, opacity: dem ? 0.55 : 1, depthWrite: !dem }));
    m.userData = { s, col, label: label(s), k: meshes.length };
    m.visible = s.file !== 'units.ts'; // le unità coprono le superfici: partono spente
    meshes.push(m); (groups[s.file] || (groups[s.file] = new THREE.Group())).add(m);
  }
  Object.values(groups).forEach(g => root.add(g)); V3.scene.add(root); V3.root = root; V3.groups = groups; V3.meshes = meshes; V3.sel = V3.hov = null;
  const ex = Number($('#ex').value); root.scale.y = ex;
  V3.home = () => { const r = 100 * 0.9; V3.camera.position.set(-r * 0.9, r * 0.75, r * 1.1); V3.controls.target.set(0, 0, 0); V3.controls.update(); V3.draw(); };
  V3.home();
  // legenda: un gruppo per file, espandibile, con una casella per ogni geometria
  const NAMES = { 'dem.ts': 'Topografia (DEM)', 'faults.ts': 'Faglie', 'horizons.ts': 'Superfici', 'units.ts': 'Unità' };
  const CHEV = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  $('#layers').innerHTML = `<p class="lg-t">Legenda <span class="mute">· apri un gruppo per accendere o spegnere le singole geometrie</span></p>` + Object.keys(NAMES).filter(f => groups[f]).map(f => {
    const ms = groups[f].children, id = 'lg-' + f.replace('.ts', ''), cols = [...new Set(ms.map(m => m.userData.col))].slice(0, 4);
    const sw = cols.length > 1 ? `linear-gradient(135deg,${cols.map((c, i) => `${c} ${i / cols.length * 100}% ${(i + 1) / cols.length * 100}%`).join(',')})` : cols[0];
    return `<div class="lg"><div class="lg-h"><button type="button" class="lg-x" aria-expanded="false" aria-controls="${id}" aria-label="Espandi ${NAMES[f]}">${CHEV}</button><label><input type="checkbox" data-g="${f}"><span class="sw" style="background:${sw}"></span>${NAMES[f]} <span class="mute">(${ms.length})</span></label></div>
      <ul class="lg-l" id="${id}" hidden>${ms.map(m => { const u = m.userData; return `<li data-k="${u.k}"><input type="checkbox" data-k="${u.k}" aria-label="Mostra ${esc(u.s.name)}"><span class="sw" style="background:${u.col}"></span><button type="button" class="lg-n" data-sel="${u.k}" title="Seleziona ${esc(u.s.name)}"><span>${esc(u.s.name)}</span>${u.label ? `<small>${esc(u.label)}</small>` : ''}</button></li>`; }).join('')}</ul></div>`;
  }).join('');
  syncLegend(); showInfo(null); setMode(V3.mode || 'rot');
  requestAnimationFrame(V3.size);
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
    const hex = /^color_(fault|surface|unit)$/.test(k) && D.colors[String(parseInt(v, 10))];
    if (hex) return `<span class="sw" style="background:${esc(hex)};margin-right:6px;vertical-align:-2px"></span>${esc(v)} <small>${esc(hex)}</small>`;
    const L = D.labels[v]; return L && L[0] ? `${esc(v)}<small>${esc(L[0])}</small>` : esc(v);
  };
  box.style.setProperty('--c', u.col); $('#infoSw').style.background = u.col;
  $('#infoT').innerHTML = `<b>${esc(s.name)}</b><span>${u.label ? esc(u.label) + ' · ' : ''}${esc(s.file)}, ${(s.idx.length / 3).toLocaleString('it-IT')} triangoli</span>`;
  $('#pick').innerHTML = row ? `<table>${Object.entries(row).filter(([k]) => k !== '_line' && k !== 'id').map(([k, v]) => `<tr><td>${esc(k)}</td><td>${val(k, v)}</td></tr>`).join('')}</table>` : `<p class="mute" style="margin:6px 0">${t ? 'Nessuna riga con questo ID in ' + esc(t) + '.' : 'La topografia non ha attributi.'}</p>`;
  box.hidden = false; $('#pick').scrollTop = 0;
}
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
  const hit = V3.ray.intersectObjects(V3.meshes.filter(o => o.visible), false)[0];
  return hit ? hit.object : null;
}
function pickAt(e) { const m = hitAt(e); select(m && m === V3.sel ? null : m); }
// passaggio del mouse in modalità freccia: evidenzia la geometria e mostra il nome
function hover() {
  V3.raf = 0;
  const e = V3.mv, m = e && V3.mode === 'sel' ? hitAt(e) : null, tip = $('#tip');
  if (m !== V3.hov) { const old = V3.hov; V3.hov = m; glow(old); glow(m); V3.draw(); }
  if (!m) { tip.hidden = true; return; }
  const r = $('#stage').getBoundingClientRect(), u = m.userData;
  tip.innerHTML = `<b>${esc(u.s.name)}</b>${u.label ? ' · ' + esc(u.label) : ''}`;
  tip.style.left = Math.min(e.clientX - r.left + 14, r.width - 200) + 'px'; tip.style.top = (e.clientY - r.top) + 'px'; tip.hidden = false;
}
function setMode(mode) {
  if (!V3) return;
  V3.mode = mode; V3.controls.enableRotate = mode === 'rot';
  $('#stage').classList.toggle('sel', mode === 'sel');
  $('#tSel').setAttribute('aria-pressed', mode === 'sel'); $('#tRot').setAttribute('aria-pressed', mode === 'rot');
  $('#hint').textContent = mode === 'sel' ? 'Freccia: clic su una superficie o un\'unità per selezionarla · rotella per lo zoom' : 'Trascina per ruotare · clic su una superficie per selezionarla';
  if (mode !== 'sel') { V3.mv = null; hover(); }
}
$('#tSel').addEventListener('click', () => setMode('sel'));
$('#tRot').addEventListener('click', () => setMode('rot'));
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

/* ---------- modelli di file ---------- */
{
  const T = G.templates(), C = { 'main_fault_attributes.csv': 'var(--carg-0)', 'main_fault_derived_attributes.csv': 'var(--carg-0)', 'main_fault_kinematics_attributes.csv': 'var(--carg-0)', 'main_horizon_attributes.csv': 'var(--carg-2)', 'main_horizon_derived_attributes.csv': 'var(--carg-2)', 'main_unit_attributes.csv': 'var(--carg-3)', 'descriptor.json': 'var(--carg-4)' };
  const D2 = { 'main_fault_attributes.csv': 'Una riga per faglia: nome, tipo, colore, metodi, attiva/sismogenetica/capace.', 'main_fault_derived_attributes.csv': 'Giacitura media delle faglie, interi in gradi (deg).', 'main_fault_kinematics_attributes.csv': 'Rigetti decimali in mm, rake e pitch interi in gradi.', 'main_horizon_attributes.csv': 'Una riga per superficie: contatto, colore, età, unità sopra e sotto.', 'main_horizon_derived_attributes.csv': 'Giacitura media delle superfici, interi in gradi (deg).', 'main_unit_attributes.csv': 'Una riga per unità: tipo, litologie, colore, superfici di tetto e letto, età, evento.', 'descriptor.json': 'Metadati del modello. meta_url resta null, le date in ISO 8601.' };
  $('#tpl').innerHTML = Object.keys(T).map(n => { const cols = G.CSV[n] ? G.CSV[n].cols : Object.keys(G.DESCRIPTOR); return `<div class="card" style="--c:${C[n]}"><div class="thumb"></div><div class="in"><h3 style="font-family:ui-monospace,Menlo,Consolas,monospace;font-size:15.5px;font-weight:600;overflow-wrap:anywhere">${esc(n)}</h3><p>${esc(D2[n])}</p><div class="cols">${cols.map(c => `<code>${esc(c)}</code>`).join('')}</div><div class="act"><button class="btn" type="button" data-cp="${esc(n)}">Copia ${n.endsWith('.csv') ? "l'intestazione" : 'il modello'}</button></div></div></div>`; }).join('');
  $('#tpl').addEventListener('click', e => { const b = e.target.closest('[data-cp]'); if (b) { const t = T[b.dataset.cp]; (navigator.clipboard ? navigator.clipboard.writeText(t.trim()) : Promise.reject()).then(() => toast('Copiato'), () => toast('Copia non riuscita')); } });
  // versione offline: lo zip si costruisce dai file della pagina stessa, così è sempre aggiornato
  const APP_FILES = ['index.html', 'app.js', 'engine.js', 'example.js', 'data/domains.js', 'vendor/jszip.min.js', 'vendor/three.min.js', 'vendor/OrbitControls.js', 'fonts/TitilliumWeb-Regular.woff2', 'fonts/TitilliumWeb-SemiBold.woff2', 'fonts/TitilliumWeb-Bold.woff2', 'fonts/OFL.txt'];
  if (location.protocol === 'file:') { const o = $('#offline'); if (o) o.hidden = true; const l = document.querySelector('a[href="#offline"]'); if (l) l.hidden = true; }
  $('#dlApp').addEventListener('click', async e => {
    if (!window.JSZip) return;
    const b = e.currentTarget; b.disabled = true;
    try {
      const z = new JSZip();
      for (const f of APP_FILES) { const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw new Error(f); z.file('geoit3d-check/' + f, await r.arrayBuffer()); }
      z.file('geoit3d-check/LEGGIMI.txt', 'Geo-IT3D Check, versione offline.\nApri index.html con un doppio clic: funziona senza connessione e i file restano sul tuo computer.\n');
      await save('geoit3d-check.zip', await z.generateAsync({ type: 'blob' }));
    } catch (err) { console.warn(err); toast('Download non riuscito: riprova.'); }
    b.disabled = false;
  });
  $('#dlTpl').addEventListener('click', async () => { if (!window.JSZip) return; const z = new JSZip(); for (const [n, t] of Object.entries(T)) z.file('modello_geoit3d/' + n, t); z.file('modello_geoit3d/LEGGIMI.txt', 'Intestazioni corrette per i file del pacchetto Geo-IT3D.\nAggiungi dem.ts, faults.ts, horizons.ts e units.ts esportati in GOCAD TSurf.\nCodifica UTF-8 senza BOM, fine riga LF, separatore virgola.\n'); save('modello_geoit3d.zip', await z.generateAsync({ type: 'blob' })); });
}

/* ---------- ricerca codici ---------- */
function initCodes() {
  const F = { type_fault: 'Tipo di faglia', type_contact: 'Tipo di contatto', type_unit: 'Tipo di unità', evaluation_method: 'Metodo di valutazione', observation_method: 'Metodo di osservazione', age_up: 'Età (age_up, age_low, age_min/max_surface)', type_lithology_main: 'Litologia (main e sec)', type_event_process: 'Processo (evento)', type_event_environment: 'Ambiente (evento)', color_surface: 'Colori (color_surface, color_unit)', color_fault: 'Colori delle faglie (color_fault)' };
  const sel = $('#cField'), q = $('#cQ');
  sel.innerHTML = '<option value="*">Tutti i campi</option>' + Object.entries(F).map(([k, v]) => `<option value="${k}">${esc(v)} (${D.domains[k].length})</option>`).join('');
  const draw = () => {
    const s = q.value.trim().toLowerCase(), k = sel.value, rows = [];
    for (const f of k === '*' ? Object.keys(F) : [k]) for (const c of D.domains[f]) {
      const col = f.startsWith('color'), L = D.labels[c] || ['', ''];
      rows.push([c, col ? `<span class="sw" style="background:${esc(D.colors[c] || '#fff')};margin-right:8px;vertical-align:-2px"></span>${esc(D.colors[c] || '')}` : esc(L[0]), L[1], (c + ' ' + (col ? D.colors[c] : L[0])).toLowerCase(), F[f]]);
    }
    const seen = new Set(), uniq = rows.filter(r => { const key = r[0] + r[4]; if (seen.has(key)) return false; seen.add(key); return true; });
    const hit = s ? uniq.filter(r => r[3].includes(s)) : uniq, show = hit.slice(0, 250);
    $('#cInfo').textContent = hit.length + (hit.length === 1 ? ' codice' : ' codici') + (hit.length > 250 ? ', ne mostro 250: affina la ricerca' : '');
    $('#cRows').innerHTML = show.length ? show.map(r => `<tr><td>${esc(r[0])}</td><td>${r[1]}${k === '*' ? `<br><small class="mute">${esc(r[4])}</small>` : ''}</td><td>${/^https?:\/\//.test(r[2]) ? `<a href="${esc(r[2])}">apri</a>` : '<span class="mute">–</span>'}</td></tr>`).join('') : '<tr><td colspan="3">Nessun codice trovato. Prova con una parola in inglese.</td></tr>';
  };
  sel.addEventListener('change', draw); q.addEventListener('input', draw); draw();
}

/* ---------- navigazione ---------- */
const navSync = () => { const h = location.hash.slice(1) || 'verifica'; document.querySelectorAll('header.top nav a').forEach(a => a.toggleAttribute('aria-current', a.getAttribute('href') === '#' + h)); };
window.addEventListener('hashchange', navSync); navSync();
}
