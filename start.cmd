@echo off
chcp 65001 >nul
rem Запуск Amaray одной командой (Windows): бэкенд и фронтенд вместе, в одном окне.
rem   start.cmd          — обычный запуск, сайт: http://localhost:5173
rem   start.cmd --host   — ещё и для телефона в той же Wi-Fi сети
rem Выключить: кнопка «Выключить» в приложении, закрыть это окно или Ctrl+C.
rem Всё делает tools\run.mjs (общий для Windows и Linux). JDK 21 он находит сам, даже без JAVA_HOME.
cd /d "%~dp0"
node tools\run.mjs %*
rem При ошибке окно не закрывается сразу, чтобы было видно, что случилось (важно при запуске с ярлыка)
if errorlevel 1 pause
