@echo off
chcp 65001 >nul
rem Запуск Amaray одной командой (Windows): бэкенд и фронтенд вместе.
rem   start.cmd          — обычный запуск, сайт: http://localhost:5173
rem   start.cmd --host   — ещё и для телефона в той же Wi-Fi сети
rem Бэкенд открывается в отдельном окне. Чтобы остановить всё, закройте оба окна.
cd /d "%~dp0"

start "Amaray backend" cmd /k mvnw.cmd spring-boot:run

rem Ждём, пока бэкенд ответит (обычно 10–20 секунд), и только потом запускаем фронтенд и браузер
echo Жду, пока бэкенд запустится...
set /a TRIES=0
:wait_backend
curl -s -o nul http://localhost:8080/api/settings/world-year && goto backend_ready
set /a TRIES+=1
if %TRIES% GEQ 120 (
  echo Бэкенд не ответил за 2 минуты, смотрите окно Amaray backend.
  goto backend_ready
)
timeout /t 1 /nobreak >nul
goto wait_backend
:backend_ready


cd frontend
if not exist node_modules call npm install
call npm run dev -- %*
