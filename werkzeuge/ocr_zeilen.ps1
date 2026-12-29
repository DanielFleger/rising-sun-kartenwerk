# Liefert je Bild die Lage aller erkannten Textzeilen (Windows-Texterkennung, offline).
# Aufruf: powershell -ExecutionPolicy Bypass -File werkzeuge\ocr_zeilen.ps1 <ausgabe.json> <bild1> [<bild2> ...]
# Ausgabe: JSON-Liste { datei, breite, hoehe, zeilen: [ { text, x, y, b, h } ] }
param([string]$Ausgabe, [Parameter(ValueFromRemainingArguments = $true)][string[]]$Bilder)

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Foundation, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Warte($op, [Type]$typ) { $t = $asTask.MakeGenericMethod($typ).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }

$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage((New-Object Windows.Globalization.Language 'en-US'))
if ($null -eq $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
$liste = @()
foreach ($b in $Bilder) {
    $datei = Warte ([Windows.Storage.StorageFile]::GetFileFromPathAsync((Resolve-Path $b).Path)) ([Windows.Storage.StorageFile])
    $strom = Warte ($datei.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    $dec = Warte ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($strom)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bmp = Warte ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $erg = Warte ($engine.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult])
    $zeilen = @()
    foreach ($z in $erg.Lines) {
        $x0 = 1e9; $y0 = 1e9; $x1 = 0; $y1 = 0
        foreach ($w in $z.Words) { $r = $w.BoundingRect
            if ($r.X -lt $x0) { $x0 = $r.X }; if ($r.Y -lt $y0) { $y0 = $r.Y }
            if ($r.X + $r.Width -gt $x1) { $x1 = $r.X + $r.Width }; if ($r.Y + $r.Height -gt $y1) { $y1 = $r.Y + $r.Height } }
        $zeilen += [pscustomobject]@{ text = $z.Text; x = [int]$x0; y = [int]$y0; b = [int]($x1 - $x0); h = [int]($y1 - $y0) }
    }
    $liste += [pscustomobject]@{ datei = $b; breite = $bmp.PixelWidth; hoehe = $bmp.PixelHeight; zeilen = $zeilen }
    $strom.Dispose()
}
$liste | ConvertTo-Json -Depth 5 | Out-File -Encoding utf8 $Ausgabe
