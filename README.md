# Geo-IT3D Model Check

Strumento web per verificare e correggere i pacchetti di file destinati al visualizzatore **Geo-IT3D**
(dem.ts, faults.ts, horizons.ts, units.ts, descriptor.json e i 6 CSV di attributi).

Porta nel browser le regole del notebook [check-GeoIT3D-model](https://github.com/BaterHub/check-GeoIT3D-model)
e aggiunge correzioni automatiche, anteprima 3D, modelli vuoti e ricerca nei codici.
Tutto gira in locale nel browser: i file non vengono caricati su nessun server.

## Struttura

| File | Contenuto |
|---|---|
| `index.html` | Pagina e stili |
| `app.js` | Interfaccia: caricamento file/cartelle/zip, risultati, download, vista 3D, modelli, codici |
| `engine.js` | Motore `GeoCheck`: `validate`, `fix`, `report`, `templates`, parser CSV e GOCAD |
| `example.js` | Pacchetto di esempio `DEMO` con errori voluti, scelti fra i più comuni |
| `data/domains.js` | Codelist (da `code_domain.csv`), etichette e colori (`window.GEO_DOMAINS`) |
| `vendor/` | three.js 0.147 + OrbitControls, JSZip 3.10.1 (licenza MIT) |
| `tools/build_domains.py` | Rigenera `data/domains.js` |

## Come si apre

- **Online**: con GitHub Pages (Settings → Pages → Deploy from a branch → `main`, `/ (root)`), all'indirizzo
  https://baterhub.github.io/geoit3d-check/ (il repository deve essere pubblico su un account gratuito).
- **Offline**: scarica lo zip (Code → Download ZIP), estrailo e apri `index.html` con doppio clic.
  Non serve installare nulla né avere la connessione.

## Lavorare in locale (VS Code)

Basta aprire `index.html` nel browser. Per il ricaricamento automatico mentre modifichi,
usa l'estensione **Live Server** (suggerita all'apertura della cartella) e *Go Live*.

## Verifiche

Le regole seguono il notebook Python; quelle in più sono segnate nel risultato come *verifica aggiuntiva*
(ordine colonne, intervalli dei valori, riferimenti tra file, coerenza `code_model`, area rispetto al DEM,
codifica dei file non CSV).

Un file `.ts` oltre 1,5 GB (di solito un DEM troppo fitto) non sta nella memoria del browser: lo strumento non lo carica,
spiega perché e come alleggerirlo, e controlla normalmente gli altri file.

Differenze note del notebook Python (da correggere lì):
- rifiuta le colonne di `main_fault_kinematics_attributes.csv` che contengono solo interi;
- va in errore quando una colonna `*_uom` è tutta vuota;
- vuole `creation datetime` e `publication datetime` con lo spazio nel descriptor (linee guida e Geo-IT3D usano il trattino basso);
- considera obbligatori `faults.ts` e `horizons.ts`, che possono mancare se il modello non ha faglie o superfici (qui è un avviso).
