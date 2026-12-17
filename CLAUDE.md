# Geo-IT3D Model Check: note per chi lavora sul progetto

- Lingua: italiano (interfaccia, commenti, commit).
- Strumento web statico che verifica e corregge i pacchetti per il visualizzatore Geo-IT3D. Porta in JS le regole del notebook Python BaterHub/check-GeoIT3D-model: i risultati devono restare uguali al notebook. I controlli in più sono marcati "verifica aggiuntiva".
- Deve funzionare aperto con doppio clic (file://): niente build, niente fetch di file locali, niente CDN obbligatori. Le codelist sono in data/domains.js (window.GEO_DOMAINS), rigenerabili con tools/build_domains.py. Colori ed età CARG in data/carg.js (window.GEO_CARG). Voci del Glossario CARG in data/glossario.js (window.GEO_GLOSS), rigenerabili con tools/build_glossario.ps1 dal file carg/sql/glossario/02_dati.sql di carg-gate.
- Guida interattiva, glossario e passi della guida in guida.js (caricato prima di app.js).
- Se aggiungi file necessari alla pagina (font, immagini, script), aggiungili anche a APP_FILES in app.js: è la lista usata per creare lo zip della versione offline.
- Logica in engine.js (validate, fix, report, templates); interfaccia in app.js; stile nel blocco style di index.html (variabili in :root).
- Lo strumento diventerà ufficiale ISPRA. Lo stile va allineato a CARG-Gate (repo interno carg-gate). I progetti dell'ecosistema CARG stanno in _riferimenti/, che è in .gitignore: non copiarli interi nel repo e non committare quella cartella, prendi solo ciò che serve (colori, font, asset).
- Pubblicazione prevista: GitHub Pages (baterhub.github.io/geoit3d-check) quando il repo sarà pubblico.
- Difetti noti del notebook Python: rifiuta le colonne kinematics con soli interi; va in errore se una colonna *_uom è tutta vuota; in descriptor.json pretende 'creation datetime' e 'publication datetime' con lo spazio, mentre linee guida (§4.1.1) e Geo-IT3D usano il trattino basso (lo strumento accetta entrambi); considera obbligatori faults.ts e horizons.ts, che Geo-IT3D ora accetta assenti (lo strumento dà solo un avviso; se il .ts c'è, le sue tabelle CSV restano obbligatorie: vedi MAYBE in engine.js).
