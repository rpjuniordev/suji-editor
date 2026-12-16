#!/usr/bin/env bash
# Desinstala o Sūji Editor. As cifras e os áudios NÃO são apagados.
set -u
D="${XDG_DATA_HOME:-$HOME/.local/share}"
rm -f "$D/applications/suji-editor.desktop" "$HOME/.local/bin/suji-editor"
rm -f "$(xdg-user-dir DESKTOP 2>/dev/null || echo "$HOME/Desktop")/suji-editor.desktop"
rm -f "$D/mime/packages/suji.xml"
rm -f "$D"/icons/hicolor/*/apps/suji-editor.png "$D"/icons/hicolor/*/mimetypes/application-x-suji.png
update-mime-database "$D/mime" >/dev/null 2>&1 || true
update-desktop-database "$D/applications" >/dev/null 2>&1 || true
rm -rf "$D/suji"
echo "O Sūji foi desinstalado. Suas cifras continuam na pasta das cifras."
