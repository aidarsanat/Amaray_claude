#!/usr/bin/env bash
# Запуск Amaray одной командой: бэкенд (порт 8080) и фронтенд (порт 5173) вместе.
#   ./start.sh          — обычный запуск, сайт: http://localhost:5173
#   ./start.sh --host   — ещё и для телефона в той же Wi-Fi сети (адрес покажет строка Network)
# Ctrl+C останавливает обе части.

cd "$(dirname "$0")" || exit 1

# При выходе (Ctrl+C или ошибка) остановить бэкенд и дождаться, пока он закроет базу,
# чтобы скрипт завершался последним и его сообщения не печатались после приглашения терминала
stop() {
  trap - EXIT INT TERM
  kill $(jobs -p) 2>/dev/null
  wait 2>/dev/null
  echo "Amaray остановлен."
}
trap stop EXIT INT TERM

echo "Запускаю бэкенд…"
./mvnw -q spring-boot:run &
BACKEND=$!

# Ждём, пока бэкенд ответит (обычно 10–20 секунд), и только потом запускаем фронтенд и браузер,
# иначе фронтенд сыплет красными «http proxy error», пока бэкенд не готов
printf "Жду, пока бэкенд запустится"
for _ in $(seq 1 120); do
  if ! kill -0 "$BACKEND" 2>/dev/null; then
    echo; echo "Бэкенд не запустился, смотрите сообщения выше."; exit 1
  fi
  if curl -s -o /dev/null http://localhost:8080/api/settings/world-year; then
    echo " готово."; break
  fi
  printf "."; sleep 1
done

echo "Запускаю фронтенд…"
cd frontend || exit 1
[ -d node_modules ] || npm install   # первый запуск на этом компьютере
npm run dev -- "$@"
