#!/usr/bin/env bash
# Monta suji-linux-<versão>.zip (instalador para Linux).
set -euo pipefail
cd "$(dirname "$0")"
VERSAO=$(grep -m1 '^version' ../../pyproject.toml | cut -d'"' -f2)
T=$(mktemp -d); P="$T/suji-linux-$VERSAO"; mkdir -p "$P/app"
cp ../../pyproject.toml ../../LEIAME.md "$P/app/"
cp -r ../../suji_motor ../../suji_editor "$P/app/"
find "$P" -name __pycache__ -prune -exec rm -rf {} +
cp instalar.sh desinstalar.sh montar-appimage.sh ../LICENCAS.txt "$P/"
cp ../../suji_editor/static/suji.png "$P/suji.png"
chmod +x "$P/instalar.sh" "$P/desinstalar.sh"
(cd "$T" && zip -qr "suji-linux-$VERSAO.zip" "suji-linux-$VERSAO")
mv "$T/suji-linux-$VERSAO.zip" /mnt/project-files/suji/
rm -rf "$T"
echo "Pronto: /mnt/project-files/suji/suji-linux-$VERSAO.zip"
