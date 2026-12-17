/* Aiuto per chi costruisce un modello: glossario CARG, guida interattiva (come in CARG-Gate)
   e avanzamento dei passi della sezione "Come si costruisce un modello".
   Caricato prima di app.js: glossTerm e glossLink servono anche lì. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* modalità privata */ } }
  };

  /* ---------- glossario CARG ---------- */
  const GL = window.GEO_GLOSS || null;
  const glossTerm = code => (GL && GL.codes[code]) || null;
  const glossLink = (term, text) => GL ? `<a class="gl" href="${esc(GL.url + encodeURIComponent(term))}" data-gl="${esc(term)}">${esc(text || term)}</a>` : esc(text || term);
  window.glossTerm = glossTerm; window.glossLink = glossLink;

  // le voci della guida scritte come <a data-gl="Faglia">faglia</a> prendono il link
  const linkTerms = () => document.querySelectorAll('[data-gl]:not([href])').forEach(a => { if (GL) a.href = GL.url + encodeURIComponent(a.dataset.gl); a.classList.add('gl'); });

  let pop = null;
  const closePop = () => { if (pop) { pop.remove(); pop = null; } };
  document.addEventListener('click', e => {
    const a = e.target.closest('a.gl[data-gl]');
    if (!a) { if (pop && !e.target.closest('.glpop')) closePop(); return; }
    if (e.ctrlKey || e.metaKey || e.shiftKey || !GL) return;
    e.preventDefault(); closePop();
    const t = a.dataset.gl, def = GL.terms[t];
    pop = document.createElement('div'); pop.className = 'glpop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Glossario CARG: ' + t);
    pop.innerHTML = `<div class="glpop-h"><small>Glossario CARG</small><button type="button" aria-label="Chiudi">×</button></div><b>${esc(t)}</b><p>${def ? esc(def) : 'Definizione disponibile nel Glossario 3.0 del Progetto CARG.'}</p><a href="${esc(a.href)}" target="_blank" rel="noopener">Apri la voce nel glossario</a>`;
    document.body.appendChild(pop);
    const r = a.getBoundingClientRect(), w = Math.min(360, innerWidth - 24);
    pop.style.width = w + 'px';
    pop.style.left = Math.max(12, Math.min(r.left, innerWidth - w - 12)) + 'px';
    const h = pop.offsetHeight, below = r.bottom + 8 + h < innerHeight;
    pop.style.top = (below ? r.bottom + 8 : Math.max(12, r.top - h - 8)) + 'px';
    pop.querySelector('button').addEventListener('click', closePop);
    pop.querySelector('a').focus({ preventScroll: true });
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && pop) closePop(); });
  addEventListener('scroll', closePop, { passive: true });

  /* ---------- passi della guida: spunte salvate nel browser ---------- */
  function initPath() {
    const box = $('#percorso'); if (!box) return;
    const items = [...box.querySelectorAll('li[data-k]')];
    const done = new Set((store.get('gi3d-passi') || '').split(',').filter(Boolean));
    const sync = () => {
      items.forEach(li => { const on = done.has(li.dataset.k); li.classList.toggle('fatto', on); const c = li.querySelector('.p-ok input'); if (c) c.checked = on; });
      const n = items.filter(li => done.has(li.dataset.k)).length, bar = $('#percorsoBar');
      if (bar) { bar.style.setProperty('--p', (100 * n / items.length) + '%'); bar.querySelector('span').textContent = n ? `${n} di ${items.length} passi fatti` : `${items.length} passi`; }
    };
    box.addEventListener('change', e => {
      const c = e.target.closest('.p-ok input'); if (!c) return;
      const k = c.closest('li').dataset.k; c.checked ? done.add(k) : done.delete(k);
      store.set('gi3d-passi', [...done].join(',')); sync();
      // passo fatto: apre il successivo
      if (c.checked) { const i = items.indexOf(c.closest('li')), nx = items[i + 1]; c.closest('li').querySelector('details').open = false; if (nx && !done.has(nx.dataset.k)) nx.querySelector('details').open = true; }
    });
    const reset = $('#percorsoReset'); if (reset) reset.addEventListener('click', () => { done.clear(); store.set('gi3d-passi', ''); sync(); items.forEach((li, i) => { li.querySelector('details').open = i === 0; }); });
    sync();
    const first = items.find(li => !done.has(li.dataset.k)); if (first) first.querySelector('details').open = true;
  }

  /* ---------- guida interattiva ---------- */
  const visible = el => el && el.offsetParent !== null && !el.closest('[hidden]');

  // passi: [selettore o null, titolo, testo]; i passi con elemento non visibile si saltano
  const TOURS = {
    intro: {
      key: 'gi3d-guida-v2',
      steps: [
        [null, 'Benvenuto in Geo-IT3D Model Check', 'Lo strumento controlla il pacchetto di un modello geologico 3D prima della consegna alla Banca Dati CARG e del caricamento in Geo-IT3D. Tutto avviene nel tuo browser: nessun file viene inviato. Durante la guida puoi usare la parte di pagina illuminata. I passi sono pochi e la riapri quando vuoi con il pulsante <span class="tour-chip">?</span>.'],
        ['#askDemo', 'Vuoi vedere un esempio?', 'Se non hai ancora un pacchetto, fai verificare un modello di test con errori voluti: vedi subito come funzionano verifica, correzioni e anteprima 3D. Puoi rispondere adesso: la guida prosegue da sola.'],
        ['#demoNote', 'Stai guardando l\'esempio', 'È un modello di test con errori voluti. Quando vuoi, carichi il tuo modello da qui.'],
        ['#vhead', 'L\'esito', 'Il pacchetto è conforme quando non ha errori; gli avvisi sono ammessi. Se Geo-IT3D non riuscirebbe a caricarlo, l\'esito lo dice anche quando il pacchetto è conforme alle regole del validatore.'],
        ['#plan', 'Cosa fare adesso', 'Qui applichi con un clic le correzioni automatiche (formato dei file, intestazioni dei CSV, unità di misura, codici scritti male), scarichi lo ZIP corretto e vedi cosa va corretto a mano. Passa sopra un pulsante per sapere cosa fa.'],
        ['#filt', 'I problemi, uno per uno', 'Filtra per gravità e scegli se vederli per sezione o per oggetto. Ci arrivi anche dai riquadri «Errori», «Avvisi» e «Superate» dell\'esito: un clic e l\'elenco è già filtrato. Ogni sezione rimanda al paragrafo delle linee guida.'],
        ['#secs [data-nk]', 'Spunte e note', 'Sotto ogni problema da correggere a mano segni se l\'hai corretto e, con «Aggiungi una nota», scrivi un promemoria per te o per un collega.'],
        ['#lista .li-sec', 'Le tue note, da scaricare', 'Tutto ciò che segni sotto i problemi compare qui da solo. Apri l\'elenco per rivederlo e scaricarlo in una tabella (.csv); le note finiscono anche nel log.'],
        ['#stage', 'L\'anteprima 3D', 'Clic sinistro: informazioni e problemi della geometria. Sinistro tenuto premuto: sposti il modello. Destro tenuto premuto: lo ruoti. Rotella: zoom.'],
        ['#guida', 'Come si costruisce un modello', 'Se è il tuo primo modello, parti da qui: otto passi, dal modello concettuale alla consegna, con i rimandi al Quaderno 15, alle linee guida e al Glossario CARG. Al passo «Compila gli attributi» scarichi anche un template vuoto.'],
        ['#drop', 'Ora carica il tuo modello', 'Trascina qui la cartella o lo ZIP del tuo modello, oppure usa «Carica il modello»: in pochi secondi vedi cosa manca, cosa è sbagliato e come correggerlo. Se lo carichi adesso, la guida continua sul tuo modello.'],
        ['#helpBtn', 'Riapri la guida', 'La guida si riapre in qualsiasi momento con questo pulsante.']
      ]
    },
    esito: {
      key: 'gi3d-guida-esito-v2',
      steps: [
        ['#stepper', 'A che punto sei', 'Tre passi: carica, correggi, scarica. Qui vedi quante correzioni sono automatiche e quante richiedono una tua decisione.'],
        ['#vhead', 'L\'esito del tuo modello', 'Il pacchetto è conforme quando non ha errori; gli avvisi sono ammessi.'],
        ['#plan', 'Cosa fare adesso', 'Prima applica le correzioni automatiche: si attiva lo ZIP corretto da scaricare. Poi correggi a mano ciò che richiede una tua decisione e aggiungi qui solo i file che hai cambiato.'],
        ['#filt', 'Il dettaglio', 'I riquadri «Errori», «Avvisi» e «Superate» dell\'esito portano qui, con l\'elenco già filtrato. Ogni voce dice dove è il problema e come correggerlo. Per un codice non valido puoi scegliere quello giusto da una lista, e descriptor.json si compila con un modulo nella sua sezione. Le voci «verifica aggiuntiva» sono controlli che il validatore ufficiale non fa.'],
        ['#secs [data-nk]', 'Spunte e note', 'Sotto ogni problema da correggere a mano segni se l\'hai corretto e, con «Aggiungi una nota», scrivi un promemoria per te o per un collega.'],
        ['#lista .li-sec', 'Le tue note, da scaricare', 'Tutto ciò che segni sotto i problemi compare qui da solo. Apri l\'elenco per rivederlo e scaricarlo in una tabella (.csv); le note finiscono anche nel log.'],
        ['.cm', 'Colori e linee guida', 'Confronta i colori del pacchetto con quelli attesi dalle linee guida (età, litologia, tipo di faglia) o evidenzia in fucsia le geometrie con il colore sbagliato, inesistente o mancante. Il tratteggio grigio indica un colore che non si può mostrare: la nota sotto il menu spiega perché.'],
        ['#dlRep', 'Il log', 'Il log riassume la verifica in un file di testo, da allegare alla consegna o da condividere.']
      ]
    }
  };
  let T = null;
  function tour(name, force) {
    const def = TOURS[name]; if (!def || T) return;
    // i passi disponibili cambiano mentre si usa la pagina (per esempio dopo aver aperto l'esempio): si ricalcolano ogni volta
    const avail = () => def.steps.filter(s => !s[0] || visible($(s[0])));
    let cur = avail()[0]; if (!cur) return;
    store.set(def.key, '1');
    const velo = document.createElement('div'), luce = document.createElement('div'), card = document.createElement('div');
    velo.className = 'tour-velo'; luce.className = 'tour-luce'; card.className = 'tour-scheda';
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-labelledby', 'tourT');
    document.body.append(velo, luce, card);
    const prevFocus = document.activeElement;
    const place = () => {
      const s = cur, el = s[0] && $(s[0]);
      if (el && !visible(el)) return;
      const cw = Math.min(380, innerWidth - 24); card.style.width = cw + 'px';
      if (!el) {
        velo.style.clipPath = ''; velo.classList.add('is-pieno'); luce.classList.add('is-spenta');
        card.style.left = (innerWidth - cw) / 2 + 'px'; card.style.top = Math.max(12, (innerHeight - card.offsetHeight) / 2) + 'px'; return;
      }
      velo.classList.remove('is-pieno'); luce.classList.remove('is-spenta');
      const r = el.getBoundingClientRect(), p = 8;
      const top = Math.max(4, r.top - p), left = Math.max(4, r.left - p), bottom = Math.min(innerHeight - 4, r.bottom + p), right = Math.min(innerWidth - 4, r.right + p);
      Object.assign(luce.style, { top: top + 'px', left: left + 'px', width: (right - left) + 'px', height: (bottom - top) + 'px' });
      // il velo blocca la pagina tranne la parte illuminata, che si può usare anche durante la guida
      velo.style.clipPath = `polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,${left}px ${top}px,${right}px ${top}px,${right}px ${bottom}px,${left}px ${bottom}px,${left}px ${top}px)`;
      const ch = card.offsetHeight, gap = 14;
      let y = bottom + gap + ch < innerHeight ? bottom + gap : top - gap - ch >= 0 ? top - gap - ch : innerHeight - ch - 12;
      let x = Math.max(12, Math.min(left, innerWidth - cw - 12));
      // elemento alto: scheda di fianco se c'è posto, per non coprire i pulsanti; altrimenti dentro il riquadro, in basso
      const over = y < 0 || (y < bottom && y + ch > top), side = left - gap - cw >= 12 ? left - gap - cw : right + gap + cw <= innerWidth - 12 ? right + gap : null;
      if (over && side !== null) { x = side; y = Math.max(12, Math.min(innerHeight - ch - 12, Math.max(top, (innerHeight - ch) / 2))); }
      else if (over) { y = Math.max(12, bottom - ch - 12); x = Math.max(12, Math.min(right - cw - 12, innerWidth - cw - 12)); }
      card.style.left = x + 'px'; card.style.top = y + 'px';
    };
    const show = step => {
      cur = step; const s = cur, el = s[0] && $(s[0]), steps = avail(), i = Math.max(0, steps.indexOf(cur));
      card.innerHTML = `<div class="tour-testa"><span class="tour-icona" aria-hidden="true">${i + 1}</span><span class="tour-passo">Passo ${i + 1} di ${steps.length}</span><button type="button" class="tour-chiudi" data-tour="salta" aria-label="Chiudi la guida" title="Chiudi (Esc)">×</button></div>
        <h3 class="tour-titolo" id="tourT">${s[1]}</h3><p class="tour-testo">${s[2]}</p>
        <div class="tour-piede"><div class="tour-punti" aria-hidden="true">${steps.map((_, j) => `<span class="${j < i ? 'is-fatto' : j === i ? 'is-attivo' : ''}"></span>`).join('')}</div>
        ${i ? '<button type="button" class="tour-btn-secondario" data-tour="indietro">Indietro</button>' : ''}<button type="button" class="tour-btn-primario" data-tour="avanti">${i < steps.length - 1 ? 'Avanti' : 'Fine'}</button></div>`;
      card.classList.remove('is-entrata'); void card.offsetWidth; card.classList.add('is-entrata');
      if (el) {
        const r = el.getBoundingClientRect();
        // scroll immediato: il riquadro si sposta con la sua transizione, senza inseguire uno scroll animato
        if (r.top < 70 || r.bottom > innerHeight - 20) el.scrollIntoView({ block: r.height > innerHeight * 0.6 ? 'start' : 'center', behavior: 'auto' });
        // schermo stretto: la parte illuminata sale sotto la barra, così la scheda sta sotto e non copre i pulsanti
        const q = el.getBoundingClientRect(), ch = card.offsetHeight + 30, bar = (document.querySelector('header.top') || { offsetHeight: 0 }).offsetHeight + 12;
        if (innerWidth < 900 && q.bottom + ch > innerHeight && q.top - ch < 0 && bar + q.height + ch <= innerHeight) scrollBy({ top: q.top - bar, behavior: 'auto' });
      }
      place();
      card.querySelector('[data-tour="avanti"]').focus({ preventScroll: true });
    };
    const end = () => {
      [velo, luce, card].forEach(x => x.classList.add('is-uscita'));
      setTimeout(() => [velo, luce, card].forEach(x => x.remove()), 220);
      ro.disconnect(); document.removeEventListener('click', dopoClic); removeEventListener('resize', place); removeEventListener('scroll', place); document.removeEventListener('keydown', key, true);
      T = null; if (prevFocus && prevFocus.focus) prevFocus.focus({ preventScroll: true });
    };
    const at = () => def.steps.indexOf(cur), dopo = () => avail().find(s => def.steps.indexOf(s) > at()), prima = () => avail().filter(s => def.steps.indexOf(s) < at()).pop();
    const next = () => { const s = dopo(); if (s) show(s); else end(); }, back = () => { const s = prima(); if (s) show(s); };
    // la pagina è cambiata dopo un clic nella parte illuminata: il riquadro si adatta, o si passa oltre se quella parte non c'è più
    const check = () => {
      if (T !== me || $('#drop').classList.contains('loading')) return;
      if (!cur[0] || visible($(cur[0]))) return place();
      const s = cur[0] === '#askDemo' && def.steps.find(x => x[0] === '#drop'); if (s) show(s); else next();
    };
    const ro = new ResizeObserver(check), dopoClic = e => { if (!card.contains(e.target)) [60, 500].forEach(ms => setTimeout(check, ms)); };
    document.addEventListener('click', dopoClic);
    const key = e => {
      const el = cur[0] && $(cur[0]), inPage = !card.contains(document.activeElement) && el && el.contains(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); end(); }
      else if (inPage && e.key !== 'Tab') return;
      else if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); back(); }
      else if (e.key === 'Tab') { const b = [...card.querySelectorAll('button')].concat(el ? [el, ...el.querySelectorAll('*')].filter(x => x.matches('a[href],button:not([disabled]),input,select,textarea,summary') && visible(x)) : []), k = b.indexOf(document.activeElement); e.preventDefault(); b[(k + (e.shiftKey ? -1 : 1) + b.length) % b.length].focus(); }
    };
    card.addEventListener('click', e => { const a = e.target.closest('[data-tour]'); if (!a) return; const t = a.dataset.tour; if (t === 'avanti') next(); else if (t === 'indietro') back(); else end(); });
    velo.addEventListener('click', e => e.stopPropagation());
    addEventListener('resize', place); addEventListener('scroll', place, { passive: true }); document.addEventListener('keydown', key, true);
    requestAnimationFrame(() => [velo, luce].forEach(x => x.classList.add('is-visibile')));
    // demo: la guida prosegue sull'esempio appena aperto; altrimenti ricomincia sul modello caricato
    const me = { caricato: demo => { const s = demo && def.steps.find(x => x[0] === '#demoNote'); if (s) return show(s); end(); setTimeout(() => tour('esito', true), 300); } };
    T = me; show(cur); ro.observe(document.body);
  }
  // aperta da app.js quando compare il primo esito
  // restituisce true se la guida era già aperta e prosegue da sola
  window.guidaEsito = demo => {
    if (T) { T.caricato(demo); return true; }
    if (!demo && !store.get(TOURS.esito.key)) setTimeout(() => tour('esito'), 900);
    return false;
  };

  function init() {
    linkTerms(); initPath();
    const b = $('#helpBtn');
    // sul proprio modello la guida spiega l'esito; sull'esempio (o prima di caricare) fa il giro completo
    if (b) b.addEventListener('click', () => tour(!$('#esito').hidden && $('#demoNote').hidden ? 'esito' : 'intro', true));
    // invito nella parte iniziale della pagina
    const g = $('#tourBtn'); if (g) g.addEventListener('click', () => tour('intro', true));
    // prima visita: la guida parte da sola, se non c'è già altro in corso
    if (!store.get(TOURS.intro.key) && !location.hash.slice(1)) setTimeout(() => { if (!document.querySelector('.tour-scheda') && $('#esito').hidden) tour('intro'); }, 1200);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
