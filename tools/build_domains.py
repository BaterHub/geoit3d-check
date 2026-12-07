"""Rigenera data/domains.js (codelist, etichette e colori).

Uso:
  python tools/build_domains.py CODE_DOMAIN_CSV CARTELLA_CODELIST CARTELLA_ESEMPI data/domains.js

- CODE_DOMAIN_CSV: code_domain.csv di check-GeoIT3D-model
- CARTELLA_CODELIST: codelist.zip di GeoIT3D_to_glTF/examples, estratto
- CARTELLA_ESEMPI: cartella che contiene color_scheme.csv
"""
import csv, json, os, sys
dom_csv, cl, ex, out = sys.argv[1:5]
rows = list(csv.DictReader(open(dom_csv, encoding='utf-8-sig')))
domains = {k.strip().lower(): [] for k in rows[0]}
for r in rows:
    for k, v in r.items():
        v = (v or '').strip()
        if v: domains[k.strip().lower()].append(v)
labels = {}
for f in os.listdir(cl):
    for r in csv.DictReader(open(os.path.join(cl, f), encoding='utf-8-sig')):
        c = (r.get('CODE') or '').strip()
        if c: labels[c] = [(r.get('TYPE') or r.get('DESCR') or '').strip(), (r.get('URL') or '').strip()]
colors = {r['color']: r['RGB_code'] for r in csv.DictReader(open(os.path.join(ex, 'color_scheme.csv'), encoding='utf-8-sig'))}
data = json.dumps({'domains': domains, 'labels': labels, 'colors': colors}, ensure_ascii=False, separators=(',', ':'))
open(out, 'w', encoding='utf-8').write('/* generato da tools/build_domains.py: non modificare a mano */\nwindow.GEO_DOMAINS = ' + data + ';\n')
print({k: len(v) for k, v in domains.items()}); print('fault colors', [(c, colors.get(c)) for c in domains['color_fault']])
missing=[c for k in domains for c in domains[k] if not k.startswith('color') and c not in labels]; print('no label', len(missing), missing[:10])
