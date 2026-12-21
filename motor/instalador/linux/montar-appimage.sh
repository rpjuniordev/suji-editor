#!/usr/bin/env bash
# Monta o AppImage do Sūji Editor (arquivo único, roda em qualquer Linux x86_64 sem instalar).
# Rodar de dentro da pasta extraída do suji-linux-<versão>.zip:  bash montar-appimage.sh
# Precisa de internet só para baixar o appimagetool e os componentes (o cache do uv é reaproveitado).
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
VERSAO="$(grep -m1 '^version' "$AQUI/app/pyproject.toml" | cut -d'"' -f2)"
OBRA="${TMPDIR:-/tmp}/suji-appimage"
APPDIR="$OBRA/Suji.AppDir"
export PATH="$HOME/.local/bin:$PATH"
# internet lenta: espera mais e tenta de novo antes de desistir
export UV_HTTP_TIMEOUT="${UV_HTTP_TIMEOUT:-300}" UV_HTTP_RETRIES="${UV_HTTP_RETRIES:-8}"
command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | sh

echo "=== Montando o AppImage do Sūji Editor $VERSAO ==="
rm -rf "$OBRA" && mkdir -p "$APPDIR/usr"

# sobras de compilação de outra vez fariam o programa sair com código antigo
rm -rf "$AQUI/app/build" "$AQUI/app/"*.egg-info
# 1) Python 3.11 "standalone" (não depende do Python do sistema)
uv python install 3.11
PYBIN="$(readlink -f "$(uv python find --managed-python 3.11)")"
PYHOME="$(cd "$(dirname "$PYBIN")/.." && pwd -P)"
mkdir -p "$APPDIR/usr/python"
cp -a "$PYHOME/." "$APPDIR/usr/python/"
PY="$APPDIR/usr/python/bin/python3.11"
rm -f "$APPDIR/usr/python/lib/python3.11/EXTERNALLY-MANAGED"

# 2) Sūji + componentes dentro do AppImage
# PyTorch só de processador (o AppImage tem que rodar em qualquer PC; com CUDA passaria de 7 GB)
uv pip install --python "$PY" --system --break-system-packages \
  --extra-index-url https://download.pytorch.org/whl/cpu --index-strategy unsafe-best-match "$AQUI/app"
"$PY" -c "import suji_editor, suji_motor, webview, send2trash, qtpy; print('ok', suji_editor.__version__)"
find "$APPDIR" -name __pycache__ -prune -exec rm -rf {} +

# 3) Lançador, atalho e ícone
cat > "$APPDIR/AppRun" <<'FIM'
#!/usr/bin/env bash
AQUI="$(dirname "$(readlink -f "$0")")"
export PYTHONNOUSERSITE=1 PYTHONDONTWRITEBYTECODE=1
exec "$AQUI/usr/python/bin/python3.11" -m suji_editor "$@"
FIM
chmod +x "$APPDIR/AppRun"
cp "$AQUI/suji.png" "$APPDIR/suji-editor.png"
cp "$AQUI/suji.png" "$APPDIR/.DirIcon"
cat > "$APPDIR/suji-editor.desktop" <<'FIM'
[Desktop Entry]
Type=Application
Name=Sūji Editor
Comment=Gera cifras (letra + acordes) a partir de um áudio ou link e exporta em PDF
Exec=AppRun %f
Icon=suji-editor
Terminal=false
Categories=AudioVideo;Audio;
MimeType=application/x-suji;
FIM

# 4) Empacota
FERRAMENTA="$OBRA/appimagetool"
curl -L --fail -o "$FERRAMENTA" https://github.com/AppImage/appimagetool/releases/download/continuous/appimagetool-x86_64.AppImage
chmod +x "$FERRAMENTA"
SAIDA="$AQUI/Suji_Editor-$VERSAO-x86_64.AppImage"
ARCH=x86_64 "$FERRAMENTA" --appimage-extract-and-run --comp zstd "$APPDIR" "$SAIDA"
rm -rf "$OBRA"
echo
echo "=== Pronto: $SAIDA ($(du -h "$SAIDA" | cut -f1)) ==="
echo "Para usar: chmod +x no arquivo e dois cliques (ou ./$(basename "$SAIDA"))."
