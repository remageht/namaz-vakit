# render-overlay-icons.ps1 — бейджи кнопки в панели задач Windows (Electron setOverlayIcon):
# золотой круг с числом оставшихся часов до намаза. 0..12 и "plus" (12+).
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$dir = Join-Path $root 'desktop\overlay'
New-Item -ItemType Directory -Force $dir | Out-Null
$bg = [System.Drawing.Color]::FromArgb(212, 175, 55)
$fg = [System.Drawing.Color]::FromArgb(6, 40, 31)

function Render-Badge($label, $outPath) {
  $size = 32
  $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::Transparent)
  $brush = New-Object System.Drawing.SolidBrush($bg)
  $g.FillEllipse($brush, 1, 1, $size - 2, $size - 2)
  $fontSize = if ($label.Length -ge 3) { 11 } elseif ($label.Length -eq 2) { 14 } else { 17 }
  $font = New-Object System.Drawing.Font("Segoe UI", $fontSize, [System.Drawing.FontStyle]::Bold)
  $sf = New-Object System.Drawing.StringFormat
  $sf.Alignment = [System.Drawing.StringAlignment]::Center
  $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
  $tbrush = New-Object System.Drawing.SolidBrush($fg)
  $g.DrawString($label, $font, $tbrush, (New-Object System.Drawing.RectangleF(0, 0, $size, $size)), $sf)
  $g.Dispose()
  $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  Write-Host "OVERLAY $outPath"
}

foreach ($n in 0..12) { Render-Badge ([string]$n) (Join-Path $dir "overlay-$n.png") }
Render-Badge '12+' (Join-Path $dir 'overlay-plus.png')
Write-Host 'DONE'
