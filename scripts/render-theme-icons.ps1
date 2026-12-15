# render-theme-icons.ps1 — генерация тематических иконок: трей Electron (64px)
# в desktop/tray-icons/tray-<theme>.png и фавиконки PWA (192px) icon-<theme>.png в корне.
# Рисунок: полумесяц + восьмиконечная звезда (rub el hizb) в акцентном цвете темы.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$trayDir = Join-Path $root 'desktop\tray-icons'
New-Item -ItemType Directory -Force $trayDir | Out-Null

$ThemeColors = [ordered]@{
  gold     = [System.Drawing.Color]::FromArgb(212, 175, 55)
  green    = [System.Drawing.Color]::FromArgb(34, 197, 94)
  mono     = [System.Drawing.Color]::FromArgb(228, 228, 231)
  midnight = [System.Drawing.Color]::FromArgb(125, 211, 252)
  desert   = [System.Drawing.Color]::FromArgb(154, 116, 16)
  glass    = [System.Drawing.Color]::FromArgb(249, 217, 118)
}

function Sweep-Cw($from, $to, $through) {
  # Положительный (по часовой) проход от $from к $to, проходящий через угол $through
  $sweep = ($to - $from) % 360; if ($sweep -lt 0) { $sweep += 360 }
  $via = ($through - $from) % 360; if ($via -lt 0) { $via += 360 }
  if ($via -le $sweep) { return $sweep }
  return $sweep - 360  # идти против часовой — отрицательный sweep GDI поддержит через AddArc нельзя, развернём ниже
}

function New-CrescentPath($cx, $cy, $rOut, $offX, $offY, $rIn) {
  $ix = $cx + $offX; $iy = $cy + $offY
  $dx = $ix - $cx; $dy = $iy - $cy
  $d = [Math]::Sqrt($dx * $dx + $dy * $dy)
  $a = ($rOut * $rOut - $rIn * $rIn + $d * $d) / (2 * $d)
  $h = [Math]::Sqrt([Math]::Max(0, $rOut * $rOut - $a * $a))
  $ux = $dx / $d; $uy = $dy / $d
  $px = $cx + $a * $ux; $py = $cy + $a * $uy
  $t1x = $px + (-$uy) * $h; $t1y = $py + $ux * $h
  $t2x = $px - (-$uy) * $h; $t2y = $py - $ux * $h
  $ang = { param($x1, $y1, $x2, $y2) [Math]::Atan2($y2 - $y1, $x2 - $x1) * 180 / [Math]::PI }
  $o1 = & $ang $cx $cy $t1x $t1y; $o2 = & $ang $cx $cy $t2x $t2y
  $i1 = & $ang $ix $iy $t1x $t1y; $i2 = & $ang $ix $iy $t2x $t2y
  # Внешняя дуга: длинный путь через левую точку (угол 180)
  $oSweep = Sweep-Cw $o1 $o2 180
  # Внутренняя дуга: обратно от T2 к T1 через ЛЕВУЮ точку внутреннего круга (угол 180) —
  # именно эта дуга внутри внешнего диска вычитает его и образует серп
  $iSweep = Sweep-Cw $i2 $i1 180
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $path.AddArc(($cx - $rOut), ($cy - $rOut), (2 * $rOut), (2 * $rOut), $o1, $oSweep)
  $path.AddArc(($ix - $rIn), ($iy - $rIn), (2 * $rIn), (2 * $rIn), $i2, $iSweep)
  $path.CloseFigure()
  return $path
}

function Render-Icon($size, $color, $outPath) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::Transparent)
  $k = $size / 64.0
  $brush = New-Object System.Drawing.SolidBrush($color)
  # Звезда Руb эль-Хизб — ПОЗАДИ полумесяца (как в оригинальной иконке): два квадрата 0/45°.
  # На мелком размере трея (64px -> показ 16px) звезду не рисуем — читается только серп.
  if ($size -ge 128) {
    $pen = New-Object System.Drawing.Pen($color, [float](2 * $k))
    $half = 20 * $k
    foreach ($rot in @(0, 45)) {
      $state = $g.Save()
      $g.TranslateTransform(32 * $k, 32 * $k)
      $g.RotateTransform($rot)
      $g.DrawRectangle($pen, -$half, -$half, (2 * $half), (2 * $half))
      $g.Restore($state)
    }
  }
  $crescent = New-CrescentPath (32 * $k) (32 * $k) (22 * $k) (9.5 * $k) (-4 * $k) (18 * $k)
  $g.FillPath($brush, $crescent)
  # Маленькая звезда-точка у острия полумесяца
  $g.FillEllipse($brush, (47 * $k - 2.2 * $k), (17 * $k - 2.2 * $k), (4.4 * $k), (4.4 * $k))
  $g.Dispose()
  $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  Write-Host "ICON $outPath"
}

foreach ($name in $ThemeColors.Keys) {
  $col = $ThemeColors[$name]
  Render-Icon 64 $col (Join-Path $trayDir "tray-$name.png")
  if ($name -ne 'gold') { Render-Icon 192 $col (Join-Path $root "icon-$name.png") }
}
Write-Host 'DONE'
