/* Regole di colore delle Linee guida "Struttura Banca Dati Nazionale dei Modelli Geologici 3D" (ISPRA):
   - Tabella 2 (Colors for geochronology): colore NN per periodo, epoca ed età-piano, sottogruppi per rocce
     plutoniche/vulcaniche e metamorfiche, valori ammessi di color_tone per rango;
   - Tabella 5 (Type of faults): colore NN per tipo di faglia (rosso diretta, blu inversa, verde trascorrente, grigio indefinita).
   I limiti in Ma (base, tetto) servono solo a confrontare le età fra loro (ICS International Chronostratigraphic Chart).
   Rango: E eone, R era, P periodo, O epoca, A età-piano. Trascritto a mano dal PDF: se le linee guida cambiano, aggiorna qui. */
window.GEO_CARG = (function () {
  // codice: [rango, base Ma, tetto Ma]
  const T = {
    PC00: ['E', 4567, 538.8], HAD0: ['E', 4567, 4031], AR00: ['E', 4031, 2500], PR00: ['E', 2500, 538.8], F000: ['E', 538.8, 0],
    AR01: ['R', 4031, 3600], AR02: ['R', 3600, 3200], AR03: ['R', 3200, 2800], AR04: ['R', 2800, 2500],
    PLZ0: ['R', 2500, 1600], MSP0: ['R', 1600, 1000], NPR0: ['R', 1000, 538.8], PZ00: ['R', 538.8, 251.902], MZ00: ['R', 251.902, 66], CZ00: ['R', 66, 0],
    SID0: ['P', 2500, 2300], RHY0: ['P', 2300, 2050], ORR0: ['P', 2050, 1800], STH0: ['P', 1800, 1600], CAM0: ['P', 1600, 1400],
    ECT0: ['P', 1400, 1200], STN0: ['P', 1200, 1000], TNN0: ['P', 1000, 720], CRY0: ['P', 720, 635], EDI0: ['P', 635, 538.8],
    C000: ['P', 538.8, 486.85], O000: ['P', 486.85, 443.1], S000: ['P', 443.1, 419.2], D000: ['P', 419.2, 358.9], CR00: ['P', 358.9, 298.9],
    P000: ['P', 298.9, 251.902], TR00: ['P', 251.902, 201.4], J000: ['P', 201.4, 143.1], K000: ['P', 143.1, 66], PG00: ['P', 66, 23.03],
    NG00: ['P', 23.03, 2.58], Q000: ['P', 2.58, 0],
    TEN0: ['O', 538.8, 521], SERIE2: ['O', 521, 509], MIA0: ['O', 509, 497], FUR0: ['O', 497, 486.85],
    O001: ['O', 486.85, 471.3], O002: ['O', 471.3, 458.2], O003: ['O', 458.2, 443.1],
    LLY0: ['O', 443.1, 433.4], WEN0: ['O', 433.4, 427.4], LUD0: ['O', 427.4, 423], PRD0: ['O', 423, 419.2],
    D001: ['O', 419.2, 393.3], D002: ['O', 393.3, 382.7], D003: ['O', 382.7, 358.9],
    MIS0: ['O', 358.9, 323.2], MIS1: ['O', 358.9, 346.7], MIS2: ['O', 346.7, 330.9], MIS3: ['O', 330.9, 323.2],
    PEN0: ['O', 323.2, 298.9], PEN1: ['O', 323.2, 315.2], PEN2: ['O', 315.2, 307], PEN3: ['O', 307, 298.9],
    CIS0: ['O', 298.9, 273.01], GUD0: ['O', 273.01, 259.51], LOP0: ['O', 259.51, 251.902],
    TR01: ['O', 251.902, 246.7], TR02: ['O', 246.7, 237], TR03: ['O', 237, 201.4],
    J001: ['O', 201.4, 174.7], J002: ['O', 174.7, 161.5], J003: ['O', 161.5, 143.1], K001: ['O', 143.1, 100.5], K002: ['O', 100.5, 66],
    PAL0: ['O', 66, 56], EOC0: ['O', 56, 33.9], OLI0: ['O', 33.9, 23.03],
    MIO0: ['O', 23.03, 5.333], MIO1: ['O', 23.03, 15.98], MIO2: ['O', 15.98, 11.63], MIO3: ['O', 11.63, 5.333],
    PLI0: ['O', 5.333, 2.58], PLI1: ['O', 5.333, 3.6], PLI3: ['O', 3.6, 2.58],
    PLE0: ['O', 2.58, 0.0117], PLE1: ['O', 2.58, 0.774], PLE2: ['O', 0.774, 0.129], PLE3: ['OA', 0.129, 0.0117],
    HOL0: ['O', 0.0117, 0], HOL1: ['O', 0.0117, 0.0082], HOL2: ['O', 0.0082, 0.0042], HOL3: ['O', 0.0042, 0],
    FOR0: ['A', 538.8, 529], PIANO2: ['A', 529, 521], PIANO3: ['A', 521, 514.5], PIANO4: ['A', 514.5, 509], WUL0: ['A', 509, 504.5],
    DRU0: ['A', 504.5, 500.5], GUZ0: ['A', 500.5, 497], PAI0: ['A', 497, 494.2], JIA0: ['A', 494.2, 491], PIANO10: ['A', 491, 486.85],
    TRE0: ['A', 486.85, 477.1], FLI0: ['A', 477.1, 471.3], DAP0: ['A', 471.3, 469.4], DAR0: ['A', 469.4, 458.2], SAD0: ['A', 458.2, 452.8],
    KAA0: ['A', 452.8, 445.2], HIR0: ['A', 445.2, 443.1], RHU0: ['A', 443.1, 440.8], AER0: ['A', 440.8, 438.5], TEL0: ['A', 438.5, 433.4],
    SHE0: ['A', 433.4, 430.6], HOM0: ['A', 430.6, 427.4], GOR0: ['A', 427.4, 425.6], LDF0: ['A', 425.6, 423],
    LOK0: ['A', 419.2, 410.8], PRA0: ['A', 410.8, 407.6], EMS0: ['A', 407.6, 393.3], EIF0: ['A', 393.3, 387.7], GIV0: ['A', 387.7, 382.7],
    FRS0: ['A', 382.7, 372.2], FAM0: ['A', 372.2, 358.9], TOU0: ['A', 358.9, 346.7], VIS0: ['A', 346.7, 330.9], SPK0: ['A', 330.9, 323.2],
    BSK0: ['A', 323.2, 315.2], MOS0: ['A', 315.2, 307], KAS0: ['A', 307, 303.7], GZE0: ['A', 303.7, 298.9], ASS0: ['A', 298.9, 293.52],
    SAK0: ['A', 293.52, 290.1], ART0: ['A', 290.1, 283.5], KUN0: ['A', 283.5, 273.01], ROA0: ['A', 273.01, 266.9], WOR0: ['A', 266.9, 264.28],
    CAP0: ['A', 264.28, 259.51], WUC0: ['A', 259.51, 254.14], CHG0: ['A', 254.14, 251.902],
    IND0: ['A', 251.902, 251.2], OLE0: ['A', 251.2, 246.7], ANS0: ['A', 246.7, 241.464], LAD0: ['A', 241.464, 237], CRN0: ['A', 237, 227],
    NOR0: ['A', 227, 208.5], RHT0: ['A', 208.5, 201.4], HET0: ['A', 201.4, 199.5], SIN0: ['A', 199.5, 192.9], PLB0: ['A', 192.9, 184.2],
    TOA0: ['A', 184.2, 174.7], AAL0: ['A', 174.7, 170.9], BAJ0: ['A', 170.9, 168.2], BTH0: ['A', 168.2, 165.3], CLV0: ['A', 165.3, 161.5],
    OXF0: ['A', 161.5, 154.8], KIM0: ['A', 154.8, 149.2], TTO0: ['A', 149.2, 143.1], BER0: ['A', 143.1, 137.05], VLG0: ['A', 137.05, 132.6],
    HAU0: ['A', 132.6, 125.77], BRM0: ['A', 125.77, 121.4], APT0: ['A', 121.4, 113.2], ALB0: ['A', 113.2, 100.5], CEN0: ['A', 100.5, 93.9],
    TUR0: ['A', 93.9, 89.8], CON0: ['A', 89.8, 86.3], SAN0: ['A', 86.3, 83.6], CMP0: ['A', 83.6, 72.1], MAA0: ['A', 72.1, 66],
    DAN0: ['A', 66, 61.6], SEL0: ['A', 61.6, 59.2], THA0: ['A', 59.2, 56], YPR0: ['A', 56, 48.07], LUT0: ['A', 48.07, 41.2],
    BRT0: ['A', 41.2, 37.71], PRB0: ['A', 37.71, 33.9], RUP0: ['A', 33.9, 27.82], CHT0: ['A', 27.82, 23.03], AQT0: ['A', 23.03, 20.44],
    BUR0: ['A', 20.44, 15.98], LAN0: ['A', 15.98, 13.82], SRV0: ['A', 13.82, 11.63], TOR0: ['A', 11.63, 7.246], MES0: ['A', 7.246, 5.333],
    ZAN0: ['A', 5.333, 3.6], PIA0: ['A', 3.6, 2.58], GEL0: ['A', 2.58, 1.8], CAL0: ['A', 1.8, 0.774], CHI0: ['A', 0.774, 0.129],
    GRE0: ['A', 0.0117, 0.0082], NGR0: ['A', 0.0082, 0.0042], MEG0: ['A', 0.0042, 0]
  };
  // Tabella 2: colore NN per codice geocronologico
  const COL = {
    C000: 70, O000: 68, S000: 66, D000: 64, CR00: 62, P000: 60, TR00: 56, J000: 48, K000: 43, PG00: 36, NG00: 24, Q000: 15,
    TEN0: 70, SERIE2: 70, MIA0: 69, FUR0: 69, O001: 68, O002: 68, O003: 67, LLY0: 66, WEN0: 66, LUD0: 65, PRD0: 65,
    D001: 64, D002: 64, D003: 63, MIS0: 62, MIS1: 62, MIS2: 62, MIS3: 62, PEN0: 61, PEN1: 61, PEN2: 61, PEN3: 61,
    CIS0: 59, GUD0: 58, LOP0: 57, TR01: 56, TR02: 53, TR03: 50, J001: 48, J002: 47, J003: 44, K001: 43, K002: 40,
    PAL0: 36, EOC0: 34, OLI0: 31,
    MIO0: 28, MIO1: 27, MIO2: 23, MIO3: 20, PLI0: 19, PLI1: 18, PLI3: 17, PLE0: 15, PLE1: 12, PLE2: 11, PLE3: 8,
    HOL0: 7, HOL1: 4, HOL2: 3, HOL3: 1,
    IND0: 54, OLE0: 54, ANS0: 53, LAD0: 52, CRN0: 51, NOR0: 50, RHT0: 49, HET0: 48, SIN0: 48, PLB0: 47, TOA0: 47,
    AAL0: 46, BAJ0: 46, BTH0: 45, CLV0: 45, OXF0: 44, KIM0: 44, TTO0: 43, BER0: 42, VLG0: 42, HAU0: 41, BRM0: 41,
    APT0: 40, ALB0: 40, CEN0: 39, TUR0: 39, CON0: 38, SAN0: 38, CMP0: 37, MAA0: 37, DAN0: 36, SEL0: 35, THA0: 35,
    YPR0: 34, LUT0: 34, BRT0: 33, PRB0: 32, RUP0: 31,
    CHT0: 30, AQT0: 28, BUR0: 27, LAN0: 24, SRV0: 23, TOR0: 21, MES0: 20, ZAN0: 19, PIA0: 17, GEL0: 15, CAL0: 13,
    CHI0: 11, GRE0: 7, NGR0: 3, MEG0: 1
  };
  const ages = {};
  for (const [c, [r, b, t]] of Object.entries(T)) ages[c] = { r, b, t, c: COL[c] || null };
  return {
    ages,
    rankName: { E: 'eone', R: 'era', P: 'periodo', O: 'epoca', A: 'età-piano' },
    // color_tone ammessi per il rango del colore scelto (100 = nessuna trasparenza)
    tones: { P: [100], O: [100, 70, 50], A: [100, 70, 50, 30, 10], rock: [100] },
    // sottogruppi di colori ammessi per rocce plutoniche e vulcaniche, e per rocce metamorfiche
    igneous: [79, 80, 81, 82], metamorphic: [84, 86, 87, 90],
    // prefissi dei codici di litologia corrispondenti
    igneousLith: /^(RI|RV)-/, metamorphicLith: /^RM-/,
    // Tabella 5: colore per tipo di faglia. FAULT_AN: 111 per indicazione ISPRA (14/12/2026), il PDF riporta ancora 100
    fault: {
      CT_TECT: 111, CT_SMETA: 111, FAULT: 111, FAULT_N: 100, FAULT_T: 800, FAULT_GR: 100, FAULT_DX: 130, FAULT_SX: 130,
      FAULT_SS: 130, FAULT_SD: 111, FAULT_ND: 130, FAULT_NS: 130, FAULT_TD: 130, FAULT_TS: 130, FAULT_LT: 800,
      FAULT_RG: 800, FAULT_LC: 800, FAULT_AN: 111, FAULT_EX: 111, FAULT_OB: 130, FAULT_SC: 111, FAULT_DC: 100, FAULT_WR: 130
    },
    kinematics: { 100: 'cinematica diretta (rosso)', 800: 'cinematica inversa (blu)', 130: 'cinematica trascorrente (verde)', 111: 'cinematica indefinita (grigio)' }
  };
})();
