# Liest Text aus Bildern mit der eingebauten Windows-Texterkennung (offline, englisch).
# Aufruf: powershell -ExecutionPolicy Bypass -File werkzeuge\ocr.ps1 <bild1> [<bild2> ...]
# Ausgabe: je Bild eine Zeile JSON {"datei": ..., "text": ...}
param([Parameter(ValueFromRemainingArguments = $true)][string[]]$Bilder)

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Foundation, ContentType = WindowsRuntime]

$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Warte($op, [Type]$typ) {
    $t = $asTask.MakeGenericMethod($typ).Invoke($null, @($op))
    $t.Wait(-1) | Out-Null
    $t.Result
}

$sprache = New-Object Windows.Globalization.Language 'en-US'
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($sprache)
if ($null -eq $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
if ($null -eq $engine) { Write-Error 'Keine Windows-Texterkennung verfuegbar'; exit 2 }

foreach ($b in $Bilder) {
    $pfad = (Resolve-Path $b).Path
    $datei = Warte ([Windows.Storage.StorageFile]::GetFileFromPathAsync($pfad)) ([Windows.Storage.StorageFile])
    $strom = Warte ($datei.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    $dec = Warte ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($strom)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bmp = Warte ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $erg = Warte ($engine.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult])
    $zeilen = @($erg.Lines | ForEach-Object { $_.Text })
    $strom.Dispose()
    [pscustomobject]@{ datei = $b; text = ($zeilen -join ' | ') } | ConvertTo-Json -Compress
}
