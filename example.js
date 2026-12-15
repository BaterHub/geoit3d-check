/* Pacchetto di esempio sintetico (modello inventato "DEMO") con errori voluti, scelti fra i più comuni: serve a imparare.
   Si correggono da soli: nome di un file, separatore ';', fine riga CRLF, unità 'degrees', rigetti senza decimali, codice
   scritto male, spazio dopo 'name:', data nel formato italiano, colore della faglia antitetica.
   Vanno corretti a mano: nome oltre i 15 caratteri, 'SI' al posto di TRUE, inclinazione con i decimali, unità nel numero,
   codice della litologia inesistente, UNT_0001_003 senza riga nel CSV, riga BORDER nel file GOCAD. */
(function (root) {
  'use strict';
  function build() {
    const X0 = 300000, Y0 = 4800000, W = 10000, N = 21;
    const surf = (name, fz, opt) => {
      const o = opt || {}; let s = `GOCAD TSurf 1\nHEADER {\nname:${name}\n*visible:true\n*solid*color:${o.color || '0.8 0.6 0.3 1'}\n}\nGOCAD_ORIGINAL_COORDINATE_SYSTEM\nNAME Default\nAXIS_NAME "X" "Y" "Z"\nAXIS_UNIT "m" "m" "m"\nZPOSITIVE Elevation\nEND_ORIGINAL_COORDINATE_SYSTEM\nTFACE\n`;
      const nx = o.nx || N, ny = o.ny || N; let id = 1;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const u = i / (nx - 1), v = j / (ny - 1); const p = fz(u, v); s += `VRTX ${id++} ${p[0].toFixed(2)} ${p[1].toFixed(2)} ${p[2].toFixed(2)}\n`; }
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i + 1, b = a + 1, c = a + nx, d = c + 1; s += `TRGL ${a} ${b} ${c}\nTRGL ${b} ${d} ${c}\n`; }
      return s + 'END\n';
    };
    // volume chiuso fra due superfici: tetto, letto e pareti laterali (le pareti hanno vertici propri, così gli spigoli restano netti)
    const vol = (name, top, bot, opt) => {
      const o = opt || {}, nx = o.nx || N, ny = o.ny || N, M = nx * ny, P = [];
      for (const f of [top, bot]) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) P.push(f(i / (nx - 1), j / (ny - 1)));
      const T = [];
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i + 1, b = a + 1, c = a + nx, d = c + 1; T.push([a, b, c], [b, d, c], [M + a, M + c, M + b], [M + b, M + c, M + d]); }
      const ring = [];
      for (let i = 0; i < nx; i++) ring.push(i); for (let j = 1; j < ny; j++) ring.push(j * nx + nx - 1);
      for (let i = nx - 2; i >= 0; i--) ring.push((ny - 1) * nx + i); for (let j = ny - 2; j > 0; j--) ring.push(j * nx);
      ring.push(ring[0]);
      for (let k = 0; k < ring.length - 1; k++) {
        const n0 = P.length + 1; P.push(P[ring[k]], P[ring[k + 1]], P[M + ring[k]], P[M + ring[k + 1]]);
        T.push([n0, n0 + 2, n0 + 1], [n0 + 1, n0 + 2, n0 + 3]);
      }
      let s = `GOCAD TSurf 1\nHEADER {\nname:${name}\n*visible:true\n*solid*color:${o.color || '0.8 0.6 0.3 1'}\n}\nGOCAD_ORIGINAL_COORDINATE_SYSTEM\nNAME Default\nAXIS_NAME "X" "Y" "Z"\nAXIS_UNIT "m" "m" "m"\nZPOSITIVE Elevation\nEND_ORIGINAL_COORDINATE_SYSTEM\nTFACE\n`;
      P.forEach((p, k) => { s += `VRTX ${k + 1} ${p[0].toFixed(2)} ${p[1].toFixed(2)} ${p[2].toFixed(2)}\n`; });
      T.forEach(t => { s += `TRGL ${t[0]} ${t[1]} ${t[2]}\n`; });
      return s + 'END\n';
    };
    const xy = (u, v) => [X0 + u * W, Y0 + v * W];
    const topo = (u, v) => 320 + 140 * Math.sin(u * 3.1) * Math.cos(v * 2.2) + 60 * v;
    const fx = u => 0.55 + 0.05 * u; // traccia della faglia
    const throwAt = (u, v) => (u > fx(v) ? -180 : 0);
    const dem = surf('DEM_DEMO', (u, v) => [...xy(u, v), topo(u, v)], { color: '0.6 0.7 0.5 1' });
    const h1 = (u, v) => [...xy(u, v), Math.min(topo(u, v) - 30, 80 - 120 * u + 40 * v + throwAt(u, v))];
    const h2 = (u, v) => [...xy(u, v), -420 - 140 * u + 50 * v + throwAt(u, v)];
    const horizons = surf('SRF_0001_001', h1) + surf('SRF_0001_002', h2, { color: '0.5 0.4 0.7 1' });
    const faults = surf('FLT_0001_001', (u, v) => { const z = 450 - u * 1400; const x = X0 + W * fx(v) + (450 - z) * 0.35; return [x, Y0 + v * W, z]; }, { nx: 12, ny: 21, color: '1 0 0 1' })
      // faglia antitetica, più corta; con uno spazio dopo 'name:' e una riga BORDER, che il formato non ammette
      + surf('FLT_0001_002', (u, v) => { const z = 420 - u * 800, y = 0.2 + 0.6 * v; return [X0 + W * (fx(y) + 0.16) - (420 - z) * 0.35, Y0 + y * W, z]; }, { nx: 8, ny: 15, color: '0.6 0.6 0.6 1' }).replace('name:', 'name: ').replace(/END\n$/, 'BORDER 121 1 2\nEND\n');
    // unità: volumi chiusi fra DEM e SRF_0001_001, fra SRF_0001_001 e SRF_0001_002, e sotto (UNT_0001_003 manca apposta dal CSV)
    const h3 = (u, v) => [...xy(u, v), -900 - 100 * u];
    const units = vol('UNT_0001_001', (u, v) => [...xy(u, v), topo(u, v)], h1, { color: '0.9 0.8 0.3 1' }) + vol('UNT_0001_002', h1, h2, { color: '0.6 0.5 0.3 1' }) + vol('UNT_0001_003', h2, h3, { color: '0.5 0.5 0.5 1' });
    const crlf = s => s.replace(/\n/g, '\r\n');
    const files = {
      'dem.ts': dem, 'horizons.ts': horizons, 'faults.ts': faults, 'units.ts': units,
      'main_fault_attributes.csv': crlf('id,code_model,name_fault,name_model,name_system,type_fault,color_fault,color_tone,evaluation_method,observation_method,active_fault,seismogenic_fault,capable_fault\nFLT_0001_001,DEMO,Faglia Demo,Modello Demo,Sistema Demo,FAULT_N,100,100,M003,S003,FALSE,FALSE,nd\nFLT_0001_002,DEMO,Faglia antitetica Demo,Modello Demo,Sistema Demo,FAULT_AN,100,100,M003,S003,SI,FALSE,nd\n'),
      'main_fault_derived_attributes.csv': 'id,code_model,mean_dip_azimuth,mean_dip_azimuth_uom,mean_dip,mean_dip_uom,mean_strike,mean_strike_uom\nFLT_0001_001,DEMO,90,deg,70,deg,0,deg\nFLT_0001_002,DEMO,270,deg,70.5,deg,180,deg\n'.replace(/,/g, ';'),
      'main_fault_kinematics_attributes.csv': 'id,code_model,net_slip,net_slip_uom,hor_throw,hor_throw_uom,ver_throw,ver_throw_uom,str_slip,str_slip_uom,heave,heave_uom,dip_slip,dip_slip_uom,rake,rake_uom,pitch,pitch_uom\nFLT_0001_001,DEMO,190000,mm,,mm,180000,mm,,mm,,mm,190000,mm,-90,degrees,90,deg\nFLT_0001_002,DEMO,60 m,mm,,mm,55000,mm,,mm,,mm,60000,mm,,deg,,deg\n',
      'main_horizon_attributes.csv': 'id,code_model,name_surface,name_model,type_contact,color_surface,color_tone,age_min_surface,age_max_surface,evaluation_method,observation_method,id_ref_unit_up,id_ref_unit_down\nSRF_0001_001,DEMO,Base Plei,Modello Demo,CT_LITO,87,1,PLE1,PLE1,M003,S003,UNT_0001_001,UNT_0001_002\nSRF_0001_002,DEMO,Base Plio,Modello Demo,UN_ST,90,1,PLI1,PLI1,M003,S003,UNT_0001_002,nd\n',
      'main_horizon_derived_attribute.csv': 'id,code_model,mean_dip_azimuth,mean_dip_azimuth_uom,mean_dip,mean_dip_uom,mean_strike,mean_strike_uom\nSRF_0001_001,DEMO,95,deg,2,deg,5,deg\nSRF_0001_002,DEMO,95,deg,3,deg,5,deg\n',
      'main_unit_attributes.csv': 'id,code_model,name_unit,name_model,type_unit,type_lithology_main,type_lithology_sec,color_unit,color_tone,id_surface_top,id_surface_bottom,age_up,age_low,type_event_process,type_event_environment\nUNT_0001_001,DEMO,Sabbie Demo,Modello Demo,UNT_UBSU,sabbie,SI-CL0100,87,1,dem,SRF_0001_001,PLE3,PLE1,P001,E002\nUNT_0001_002,DEMO,Argille Demo,Modello Demo,UNT_UBSU,SI-CL0100,SI-CL0300,90,1,SRF_0001_001,SRF_0001_002,PLE1,PLI1,P001,E002\n',
      'descriptor.json': JSON.stringify({ code: 'DEMO', name: 'Modello Demo', description: { it: 'Modello dimostrativo sintetico per provare lo strumento' }, author: 'Esempio', source: 'Dati inventati', doi: '', license: 'CC BY 4.0', 'creation datetime': '30/06/2025', 'publication datetime': '2025-09-01T00:00:00', meta_url: null }, null, 2)
    };
    const enc = new TextEncoder();
    return Object.entries(files).map(([path, t]) => ({ path: 'DEMO/' + path, bytes: enc.encode(t) }));
  }
  const API = { build };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.GeoExample = API;
})(typeof self !== 'undefined' ? self : this);
