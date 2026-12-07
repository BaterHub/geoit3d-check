# Geo-IT3D Check

Strumento web per verificare e correggere i pacchetti di file destinati al visualizzatore **Geo-IT3D**
(dem.ts, faults.ts, horizons.ts, units.ts, descriptor.json e i 6 CSV di attributi).

Porta nel browser le regole del notebook [check-GeoIT3D-model](https://github.com/BaterHub/check-GeoIT3D-model)
e aggiunge correzioni automatiche, anteprima 3D, modelli vuoti e ricerca nei codici.
Tutto gira in locale nel browser: i file non vengono caricati su nessun server.

> Non è un servizio ufficiale ISPRA.

## Struttura

| File | Contenuto |
|---|---|
| `index.html` | Pagina e stili |
| `app.js` | Interfaccia: caricamento file/cartelle/zip, risultati, download, vista 3D, modelli, codici |
| `engine.js` | Motore `GeoCheck`: `validate`, `fix`, `report`, `templates`, parser CSV e GOCAD |
| `example.js` | Pacchetto di esempio `DEMO` con 6 errori voluti |
| `data/domains.json` | Codelist (da `code_domain.csv`), etichette e colori |
| `vendor/` | three.js 0.147 + OrbitControls, JSZip 3.10.1 (licenza MIT) |
| `tools/build_domains.py` | Rigenera `data/domains.json` |

## Lavorare in locale (VS Code)

La pagina legge `data/domains.json` con `fetch`, quindi va aperta tramite un server locale, non con doppio clic:

- in VS Code: estensione **Live Server** (suggerita all'apertura della cartella), poi *Go Live*;
- oppure da terminale: `python -m http.server 8000` e apri http://localhost:8000.

## Verifiche

Le regole seguono il notebook Python; quelle in più sono segnate nel risultato come *verifica aggiuntiva*
(ordine colonne, intervalli dei valori, riferimenti tra file, coerenza `code_model`, area rispetto al DEM,
codifica dei file non CSV).

Differenze note del notebook Python (da correggere lì):
- rifiuta le colonne di `main_fault_kinematics_attributes.csv` che contengono solo interi;
- va in errore quando una colonna `*_uom` è tutta vuota.
