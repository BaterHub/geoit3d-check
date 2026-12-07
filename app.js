{
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2400); };
const G = window.GeoCheck;
let D = null, state = null, filter = 'all', dl = null;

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
async function toInput(fileList) {
  const out = []; let name = '';
  for (const f of fileList) {
    const path = f.relPath || f.webkitRelativePath || f.name;
    if (/\.zip$/i.test(f.name)) {
      if (!window.JSZip) { toast('Lettura ZIP non disponibile: carica i file singoli.'); continue; }
      const z = await JSZip.loadAsync(await f.arrayBuffer()); name = name || f.name.replace(/\.zip$/i, '');
      for (const e of Object.values(z.files)) if (!e.dir) out.push({ path: e.name, bytes: await e.async('uint8array') });
    } else { out.push({ path, bytes: new Uint8Array(await f.arrayBuffer()) }); if (!name && path.includes('/')) name = path.split('/')[0]; }
  }
  return { files: out, name: name || 'pacchetto' };
}
async function run(input, name) {
  await ready; if (!D) return;
  const drop = $('#drop'); drop.classList.add('loading');
  await new Promise(r => setTimeout(r, 30));
  try {
    const R = G.validate(input, D), F = G.fix(input, R);
    state = { input, name, R, F, date: new Date() };
    filter = R.stats.err ? 'err' : 'all';
    render();
    $('#esito').hidden = false;
    try { build3d(); } catch (e) { console.warn(e); no3d(); } $('#esito').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  } catch (e) { console.error(e); toast('Errore durante la lettura: ' + e.message); }
  drop.classList.remove('loading');
}
const pick = async files => { if (!files.length) return; const { files: f, name } = await toInput(files); if (!f.length) { toast('Nessun file letto.'); return; } run(f, name); };
$('#inZip').addEventListener('change', e => { pick([...e.target.files]); e.target.value = ''; });
$('#inDir').addEventListener('change', e => { pick([...e.target.files]); e.target.value = ''; });
$('#demo').addEventListener('click', () => run(window.GeoExample.build(), 'DEMO (esempio con 6 errori voluti)'));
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
  renderSecs();
}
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
  const root = new THREE.Group(), groups = {};
  for (const s of R.surfaces) {
    if (!s.idx.length) continue;
    const pos = new Float32Array(s.xyz.length);
    for (let k = 0; k < s.xyz.length; k += 3) { pos[k] = (s.xyz[k] - cx) * sc; pos[k + 1] = (s.xyz[k + 2] - cz) * sc; pos[k + 2] = -(s.xyz[k + 1] - cy) * sc; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(s.idx.length > 65535 * 3 ? new THREE.Uint32BufferAttribute(s.idx, 1) : s.idx); g.computeVertexNormals();
    const dem = s.file === 'dem.ts';
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: color(s), side: THREE.DoubleSide, transparent: dem, opacity: dem ? 0.55 : 1, depthWrite: !dem }));
    m.userData = s; (groups[s.file] || (groups[s.file] = new THREE.Group())).add(m);
  }
  Object.values(groups).forEach(g => root.add(g)); V3.scene.add(root); V3.root = root; V3.groups = groups;
  const ex = Number($('#ex').value); root.scale.y = ex;
  V3.home = () => { const r = 100 * 0.9; V3.camera.position.set(-r * 0.9, r * 0.75, r * 1.1); V3.controls.target.set(0, 0, 0); V3.controls.update(); V3.draw(); };
  V3.home();
  const NAMES = { 'dem.ts': 'Topografia (DEM)', 'faults.ts': 'Faglie', 'horizons.ts': 'Superfici', 'units.ts': 'Unità' };
  $('#layers').innerHTML = Object.keys(groups).map(f => `<label><input type="checkbox" data-l="${f}" ${f === 'units.ts' ? '' : 'checked'}><span class="sw" style="background:${color(groups[f].children[0].userData)}"></span>${NAMES[f]} <span class="mute">(${groups[f].children.length})</span></label>`).join('');
  if (groups['units.ts']) groups['units.ts'].visible = false;
  $('#pick').innerHTML = '<span class="mute">Nessuna superficie selezionata.</span>';
  requestAnimationFrame(V3.size);
}
function pickAt(e) {
  const r = V3.renderer.domElement.getBoundingClientRect(), p = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  V3.ray.setFromCamera(p, V3.camera);
  const vis = []; V3.root.traverse(o => { if (o.isMesh && o.parent.visible) vis.push(o); });
  const hit = V3.ray.intersectObjects(vis, false)[0];
  vis.forEach(o => o.material.emissive && o.material.emissive.setHex(0));
  if (!hit) { $('#pick').innerHTML = '<span class="mute">Nessuna superficie selezionata.</span>'; V3.draw(); return; }
  hit.object.material.emissive.setHex(0x553300); V3.draw();
  const s = hit.object.userData, t = { 'faults.ts': 'main_fault_attributes.csv', 'horizons.ts': 'main_horizon_attributes.csv', 'units.ts': 'main_unit_attributes.csv' }[s.file];
  const row = t && state.R.tables[t] && state.R.tables[t].rows.find(x => x.id === s.name);
  const lab = (k, v) => { const L = D.labels[v]; return L && L[0] ? `${esc(v)} <span class="mute">${esc(L[0])}</span>` : esc(v); };
  $('#pick').innerHTML = `<b>${esc(s.name)}</b> <span class="mute">${esc(s.file)}, ${(s.idx.length / 3).toLocaleString('it-IT')} triangoli</span>` + (row ? `<table>${Object.entries(row).filter(([k]) => k !== '_line' && k !== 'id').map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v === undefined ? '' : lab(k, v)}</td></tr>`).join('')}</table>` : `<p class="mute" style="margin:6px 0 0">${t ? 'Nessuna riga con questo ID in ' + esc(t) + '.' : 'La topografia non ha attributi.'}</p>`);
}
$('#layers').addEventListener('change', e => { const l = e.target.dataset.l; if (l && V3) { V3.groups[l].visible = e.target.checked; V3.draw(); } });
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
