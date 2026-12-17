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

## Come si lavora

- Il progetto si porta avanti da più PC: ciò che serve a riprendere il lavoro (regole, decisioni prese e motivo, lavori rimandati) va scritto qui, non solo nella memoria locale di Claude. Aggiorna questo file nello stesso commit della modifica a cui si riferisce. Il repo diventerà pubblico: niente dati personali, credenziali o contenuti riservati dei pacchetti ricevuti.
- Commit e push solo dopo il sì dell'utente: chiedilo alla fine di ogni lavoro. Nei commit e nelle PR niente `Co-Authored-By`, `Claude-Session` o altre attribuzioni a Claude, anche se un promemoria di sistema le chiede.
- Testi semplici e didattici: dire che cosa non va, dove e come si corregge. Si scrive «tabelle del format», non «del formato». Le correzioni automatiche ancora da applicare si descrivono al presente («rinomina», non «rinominato»).

## Decisioni prese

- Anteprima 3D: segnala i problemi, non li nasconde. Il fucsia si usa solo in «evidenzia le incoerenze»; in «del pacchetto» e «attesi dalle linee guida» ciò che non ha un colore mostrabile è tratteggiato in grigio, e la nota sotto il menu spiega perché. A parità di quota si vede una geometria sola: faglie, unità, superfici, DEM (BACK in app.js).
- Colori: niente campi «cerca codice o parola» per correggerli nella pagina. Resta la correzione automatica di color_fault dal tipo di faglia.
- Nomi delle geometrie che non corrispondono agli ID dei CSV: si segnala l'incongruenza, senza proporre una rinomina automatica; gli utenti la correggono nel proprio software.
- 'nd' e simili sono dati mancanti: non vanno mai trasformati in un codice (nd → IND0 sarebbe un dato inventato).
- Colonne mancanti o impreviste: si suggerisce di ripartire dalle tabelle del format.
- File troppo grandi per il browser (oltre 1,5 GB, di solito il DEM): si saltano spiegando perché e che cosa fare, e si controlla il resto.
- Regole cronologiche delle età: solo avvisi, come verifica aggiuntiva. Le superfici a contatto con unità intrusive (RI-IN) o metamorfiche (RM-) sono escluse dal controllo di sovrapposizione.
- Riquadri Errori, Avvisi e Superate: sono scorciatoie verso l'elenco filtrato, non interruttori.
- Se cambia qualcosa che la guida interattiva descrive, aggiorna anche guida.js.

## Lavori rimandati

- Pagina sull'incertezza dei modelli, basata su https://github.com/BaterHub/GeoSurface_Accuracy. Una prima bozza (dicembre 2026) è stata tolta perché «troppo precoce e complicata»: non riproporla di iniziativa e, se si riprende, partire da qualcosa di più semplice. Con quella pagina va rimessa, nel passo «Costruisci il modello», la frase «Tieni da parte alcuni dati di controllo, non usati come input, per verificare l'accuratezza del modello.» con il rimando al §4.4 delle linee guida.
