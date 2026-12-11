#!/usr/bin/env bash
# Создаёт ярлык «Amaray» в меню приложений (и на рабочем столе, если он есть). Запустить один раз:
#   bash tools/create-shortcut-linux.sh
# Ярлык открывает окно терминала с ./start.sh и сам открывает сайт в браузере.
# Чтобы остановить Amaray, нажмите Ctrl+C в этом окне или просто закройте его.
set -e

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APPS="$HOME/.local/share/applications"
FILE="$APPS/amaray.desktop"
mkdir -p "$APPS"
chmod +x "$ROOT/start.sh"

cat > "$FILE" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Amaray
Comment=Таблицы фэнтези-мира
Exec=bash "$ROOT/start.sh" --open
Path=$ROOT
Icon=$ROOT/tools/amaray.png
Terminal=true
Categories=Office;
DESKTOP
chmod +x "$FILE"
update-desktop-database "$APPS" 2>/dev/null || true
echo "Ярлык добавлен в меню приложений: $FILE"

# Копия на рабочий стол (если рабочий стол показывает значки)
DESK="$(xdg-user-dir DESKTOP 2>/dev/null || true)"
if [ -n "$DESK" ] && [ -d "$DESK" ]; then
  cp "$FILE" "$DESK/amaray.desktop"
  chmod +x "$DESK/amaray.desktop"
  gio set "$DESK/amaray.desktop" metadata::trusted true 2>/dev/null || true
  echo "И на рабочий стол: $DESK/amaray.desktop"
fi
