@echo off
chcp 65001 >nul
rem Создаёт ярлык «Amaray» на рабочем столе Windows. Запустите один раз двойным щелчком.
rem Ярлык запускает start.cmd и сам открывает сайт в браузере.

set "AMARAY_ROOT=%~dp0.."
powershell -NoProfile -ExecutionPolicy Bypass -Command "$root = (Resolve-Path $env:AMARAY_ROOT).Path; $ws = New-Object -ComObject WScript.Shell; $lnk = $ws.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Amaray.lnk')); $lnk.TargetPath = (Join-Path $root 'start.cmd'); $lnk.Arguments = '--open'; $lnk.WorkingDirectory = $root; $lnk.IconLocation = (Join-Path $root 'tools\amaray.ico'); $lnk.Description = 'Amaray'; $lnk.Save()"
if errorlevel 1 (
  echo Не получилось создать ярлык.
) else (
  echo Готово: ярлык Amaray на рабочем столе.
)
pause
