# Genera data/glossario.js (window.GEO_GLOSS) dal Glossario 3.0 CARG.
# Uso: powershell -File tools/build_glossario.ps1 <02_dati.sql di carg-gate>
#   il file sta in carg-gate: carg/sql/glossario/02_dati.sql
# Tiene solo le voci utili allo strumento: quelle collegate ai codici delle
# codelist (litologie per codice Banca Dati, ambienti e processi per URI
# INSPIRE, contatti, faglie, tipi di unità e alcuni ambienti e processi con la
# tabella MANO qui sotto) e i concetti usati nella guida (CONCETTI).
# Età e metodi di valutazione e osservazione non hanno voci nel glossario.
# Il file va salvato in UTF-8 con BOM: senza, Windows PowerShell 5.1 legge male
# le lettere accentate e scarta le voci che le contengono.
param([Parameter(Mandatory = $true)][string]$Sql)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$txt = [IO.File]::ReadAllText($Sql, [Text.Encoding]::UTF8)
$dom = [IO.File]::ReadAllText((Join-Path $root 'data/domains.js'), [Text.Encoding]::UTF8)
$dom = $dom.Substring($dom.IndexOf('{')).TrimEnd().TrimEnd(';')
$D = $dom | ConvertFrom-Json

# codice della codelist -> termine del glossario, dove il legame non è automatico
# (etichette della Tabella 5 e delle codelist confrontate con le voci del glossario; FAULT_LT è "thrust fault")
$MANO = [ordered]@{
  CT_TECT = 'Contatto tettonico'; CT_SMETA = 'Contatto tettonico sinmetamorfico'
  FAULT = 'Faglia'; FAULT_N = 'Faglia diretta'; FAULT_T = 'Faglia inversa'; FAULT_SS = 'Faglia trascorrente'
  FAULT_DX = 'Faglia trascorrente destra'; FAULT_SX = 'Faglia trascorrente sinistra'
  FAULT_ND = 'Faglia transtensiva (diretta trascorrente) destra'; FAULT_NS = 'Faglia transtensiva (diretta trascorrente) sinistra'
  FAULT_TD = 'Faglia transpressiva (inversa trascorrente) destra'; FAULT_TS = 'Faglia transpressiva (inversa trascorrente) sinistra'
  FAULT_GR = 'Faglia di crescita e rotazionale'; FAULT_SD = 'Faglia sinsedimentaria'; FAULT_AN = 'Faglia antitetica'
  FAULT_SC = 'Faglia a forbice'; FAULT_DC = 'Faglia di scollamento'
  FAULT_LT = 'Sovrascorrimento (thrust)'; FAULT_RG = 'Sovrascorrimento principale'; FAULT_LC = 'Sovrascorrimento di importanza minore'
  UN_ST = 'Contatto stratigrafico inconforme'; UN_ANG = 'Discordanza angolare'; UN_PARA = 'Paraconformità'
  UN_DISC = 'Disconformità'; UN_NONC = 'Nonconformità'; UN_BUTT = 'Buttress unconformity'; CT_FACIES = 'Facies'
  UNT_UBSU = 'Unità a limiti inconformi (unconformity bounded stratigraphic units, UBSU)'; UNT_STR = 'Unità stratigrafica'
  UNT_LSTR = 'Unità litostratigrafica'; UNT_TETT = 'Unità tettonica'; UNT_META = 'Unità tettono-metamorfica'
  UNT_TSTR = 'Unità tettono-stratigrafica'
  E075 = 'Graben'; E077 = 'Half-graben'; E093 = 'Ambiente lacustre'; E048 = 'Ambiente deltizio'
  P017 = 'Deformazione'; P026 = 'Diagenesi'; P039 = 'Fagliazione'; P040 = 'Piegamento'; P062 = 'Metamorfismo'
  P010 = 'Metamorfismo di contatto'
}
$CONCETTI = @('Faglia', 'Orizzonte', 'Unità stratigrafica', 'Superficie di discontinuità', 'Facies',
  'Rocce ignee', 'Rocce plutoniche', 'Rocce vulcaniche', 'Rocce metamorfiche', 'Rocce sedimentarie')

$s = "'((?:[^']|'')*)'"; $n = "(NULL|'(?:[^']|'')*')"
$re = [regex]"\((\d+), $s, '.', (?:true|false), (?:true|false), $n, $n, $n, $n, $n, $n\)"
$i0 = $txt.IndexOf('INSERT INTO glossario.voci ('); $i1 = $txt.IndexOf('INSERT INTO glossario.voci_bibliografia')
$voci = @{}; $perCod = @{}; $perUri = @{}
function Get-Val($v) { if ($v -eq 'NULL') { return $null }; return $v.Substring(1, $v.Length - 2).Replace("''", "'") }
function Get-Plain($h) {
  if (-not $h) { return '' }
  $t = [regex]::Replace($h, '<[^>]+>', '')
  $t = [Net.WebUtility]::HtmlDecode($t) -replace '\s+', ' '
  return $t.Trim()
}
foreach ($m in $re.Matches($txt.Substring($i0, $i1 - $i0))) {
  $t = $m.Groups[2].Value.Replace("''", "'")
  $def = Get-Plain (Get-Val $m.Groups[3].Value)
  if (-not $def) { $def = Get-Plain (Get-Val $m.Groups[6].Value) }
  if (-not $def) { $def = Get-Plain (Get-Val $m.Groups[8].Value) }
  $voci[$t] = $def
  $cod = Get-Val $m.Groups[4].Value
  if ($cod) { foreach ($c in [regex]::Matches($cod, '\b[A-Z]{2}-[A-Z]{2}\d{4}\b')) { if (-not $perCod.ContainsKey($c.Value)) { $perCod[$c.Value] = $t } } }
  # gruppi: 3 definizione, 4 codice Banca Dati, 5 inspire_url, 6 inspire_def, 7 cgi_url, 8 cgi_def
  foreach ($g in 5, 7) { $u = Get-Val $m.Groups[$g].Value; if ($u) { $perUri[($u -replace '^https', 'http').TrimEnd('/')] = $t } }
}

$codes = [ordered]@{}
$campi = 'type_lithology_main', 'type_contact', 'type_fault', 'type_unit', 'type_event_environment', 'type_event_process'
foreach ($f in $campi) {
  foreach ($c in $D.domains.$f) {
    if ($codes.Contains($c)) { continue }
    $t = $null
    if ($MANO.Contains($c)) { $t = $MANO[$c] }
    elseif ($perCod.ContainsKey($c)) { $t = $perCod[$c] }
    else {
      $lb = $D.labels.$c
      if ($lb -and $lb[1]) { $u = ($lb[1] -replace '^https', 'http').TrimEnd('/'); if ($perUri.ContainsKey($u)) { $t = $perUri[$u] } }
    }
    if ($t -and $voci.ContainsKey($t)) { $codes[$c] = $t }
  }
}
$usate = [ordered]@{}
foreach ($t in @($codes.Values) + $CONCETTI) { if ($voci.ContainsKey($t) -and -not $usate.Contains($t)) {
  $d = $voci[$t]; if ($d.Length -gt 600) { $d = $d.Substring(0, $d.LastIndexOf(' ', 590)) + '…' }; $usate[$t] = $d } }
$out = [ordered]@{ url = 'https://progetto-carg.isprambiente.it/documentazione/glossario/index.php?voce='; codes = $codes; terms = $usate }
$js = "/* generato da tools/build_glossario.ps1 dal Glossario 3.0 CARG: non modificare a mano */`nwindow.GEO_GLOSS = " + ($out | ConvertTo-Json -Depth 5 -Compress) + ";`n"
[IO.File]::WriteAllText((Join-Path $root 'data/glossario.js'), $js, (New-Object Text.UTF8Encoding $false))
"codici collegati: $($codes.Count), voci: $($usate.Count)"
