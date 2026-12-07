# Genera data/glossario.js (window.GEO_GLOSS) dal Glossario 3.0 CARG.
# Uso: powershell -File tools/build_glossario.ps1 <02_dati.sql di carg-gate>
#   il file sta in carg-gate: carg/sql/glossario/02_dati.sql
# Tiene solo le voci utili allo strumento: quelle collegate ai codici delle
# codelist (litologie per codice Banca Dati, ambienti e processi per URI
# INSPIRE, contatti e faglie con la tabella MANO qui sotto) e i concetti
# usati nella guida (CONCETTI).
param([Parameter(Mandatory = $true)][string]$Sql)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$txt = [IO.File]::ReadAllText($Sql, [Text.Encoding]::UTF8)
$dom = [IO.File]::ReadAllText((Join-Path $root 'data/domains.js'), [Text.Encoding]::UTF8)
$dom = $dom.Substring($dom.IndexOf('{')).TrimEnd().TrimEnd(';')
$D = $dom | ConvertFrom-Json

# codice della codelist -> termine del glossario, dove il legame non è automatico
$MANO = [ordered]@{
  CT_TECT = 'Contatto tettonico'; FAULT = 'Faglia'; FAULT_N = 'Faglia diretta'; FAULT_T = 'Faglia inversa'
  FAULT_SS = 'Faglia trascorrente'; FAULT_LT = 'Faglia listrica'; FAULT_GR = 'Faglia di crescita'
  UN_ANG = 'Discordanza angolare'; UN_PARA = 'Paraconformità'; UN_DISC = 'Disconformità'
  CT_FACIES = 'Facies'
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
$campi = 'type_lithology_main', 'type_contact', 'type_fault', 'type_event_environment', 'type_event_process'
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
