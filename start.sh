#!/usr/bin/env bash
# Запуск Amaray одной командой: бэкенд (порт 8080) и фронтенд (порт 5173) вместе.
#   ./start.sh          — обычный запуск, сайт: http://localhost:5173
#   ./start.sh --host   — ещё и для телефона в той же Wi-Fi сети (адрес покажет строка Network)
# Ctrl+C останавливает обе части.

cd "$(dirname "$0")" || exit 1

# При выходе (Ctrl+C или ошибка) остановить всё, что запустил этот скрипт
trap 'trap - EXIT INT TERM; kill 0 2>/dev/null' EXIT INT TERM

echo "Запускаю бэкенд…"
./mvnw -q spring-boot:run &

echo "Запускаю фронтенд…"
cd frontend || exit 1
[ -d node_modules ] || npm install   # первый запуск на этом компьютере
npm run dev -- "$@"
