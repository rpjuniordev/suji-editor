#!/usr/bin/env bash
# Instalador do Sūji Editor para Linux (BigLinux, Manjaro, Ubuntu...). Não precisa de root.
#   ./instalar.sh            instala ou atualiza
#   ./instalar.sh --pasta D  usa D como pasta das cifras (sem perguntar)
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
DEST="${XDG_DATA_HOME:-$HOME/.local/share}/suji"
APPS="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
ICONES="${XDG_DATA_HOME:-$HOME/.local/share}/icons/hicolor"
MIME="${XDG_DATA_HOME:-$HOME/.local/share}/mime"
VERSAO="$(grep -m1 '^version' "$AQUI/app/pyproject.toml" | cut -d'"' -f2)"
PASTA=""
[ "${1:-}" = "--pasta" ] && PASTA="${2:-}"

echo "=== Sūji Editor $VERSAO para Linux ==="

if pgrep -f "suji_editor" >/dev/null 2>&1; then
  echo "O Sūji Editor está aberto. Salve o que estiver fazendo, feche a janela e rode o instalador de novo."
  exit 1
fi

# uv: instala o Python 3.11 e os componentes sem mexer no Python do sistema
export PATH="$HOME/.local/bin:$PATH"
# internet lenta: espera mais e tenta de novo antes de desistir
export UV_HTTP_TIMEOUT="${UV_HTTP_TIMEOUT:-300}" UV_HTTP_RETRIES="${UV_HTTP_RETRIES:-8}"
if ! command -v uv >/dev/null; then
  echo "Instalando o uv (gerenciador de Python)..."
  curl -LsSf https://astral.sh/uv/install.sh | sh
fi

# sobras de compilação de outra vez fariam o programa sair com código antigo
rm -rf "$AQUI/app/build" "$AQUI/app/"*.egg-info
echo "Copiando o programa para $DEST ..."
mkdir -p "$DEST"
rm -rf "$DEST/app"
cp -r "$AQUI/app" "$DEST/app"
cp "$AQUI/suji.png" "$DEST/suji.png"
cp "$AQUI/LICENCAS.txt" "$DEST/LICENCAS.txt"
cp "$AQUI/desinstalar.sh" "$DEST/desinstalar.sh"
chmod +x "$DEST/desinstalar.sh"

echo "Preparando o Python 3.11..."
uv venv --python 3.11 --allow-existing "$DEST/.venv"
echo "Baixando e instalando os componentes (na primeira vez leva alguns minutos, ~2 GB)..."
# Sem placa NVIDIA, usa o PyTorch só de processador: economiza uns 4 GB de bibliotecas CUDA.
if command -v nvidia-smi >/dev/null 2>&1; then
  uv pip install --python "$DEST/.venv/bin/python" --reinstall-package suji-motor "$DEST/app"
else
  uv pip install --python "$DEST/.venv/bin/python" --reinstall-package suji-motor \
    --extra-index-url https://download.pytorch.org/whl/cpu --index-strategy unsafe-best-match "$DEST/app"
  # sobras de uma instalação anterior com CUDA
  SOBRAS="$(uv pip list --python "$DEST/.venv/bin/python" 2>/dev/null | awk '/^(nvidia-|triton )/{print $1}')"
  if [ -n "$SOBRAS" ]; then
    echo "Removendo bibliotecas de placa NVIDIA que não são usadas aqui..."
    uv pip install --python "$DEST/.venv/bin/python" --reinstall-package torch --reinstall-package torchaudio \
      --extra-index-url https://download.pytorch.org/whl/cpu --index-strategy unsafe-best-match "$DEST/app"
    uv pip uninstall --python "$DEST/.venv/bin/python" $SOBRAS
  fi
fi
"$DEST/.venv/bin/python" -c "import suji_editor, suji_motor, webview, send2trash, qtpy"

# Atalho que abre o editor (e recebe um .suji pelo duplo clique)
cat > "$DEST/suji-editor" <<FIM
#!/usr/bin/env bash
exec "$DEST/.venv/bin/python" -m suji_editor "\$@"
FIM
chmod +x "$DEST/suji-editor"
mkdir -p "$HOME/.local/bin"
ln -sf "$DEST/suji-editor" "$HOME/.local/bin/suji-editor"

# Ícones: do programa e dos arquivos .suji (o mesmo, como no Windows)
for t in 48 128 256; do
  mkdir -p "$ICONES/${t}x${t}/apps" "$ICONES/${t}x${t}/mimetypes"
  "$DEST/.venv/bin/python" - "$AQUI/suji.png" "$t" "$ICONES/${t}x${t}/apps/suji-editor.png" "$ICONES/${t}x${t}/mimetypes/application-x-suji.png" <<'PY'
import sys
from PyQt6.QtGui import QImage
from PyQt6.QtCore import Qt
img = QImage(sys.argv[1]).scaled(int(sys.argv[2]), int(sys.argv[2]), Qt.AspectRatioMode.KeepAspectRatio, Qt.TransformationMode.SmoothTransformation)
for destino in sys.argv[3:]:
    img.save(destino)
PY
done

# Tipo de arquivo .suji
mkdir -p "$MIME/packages"
cat > "$MIME/packages/suji.xml" <<'FIM'
<?xml version="1.0" encoding="UTF-8"?>
<mime-info xmlns="http://www.freedesktop.org/standards/shared-mime-info">
  <mime-type type="application/x-suji">
    <comment>Cifra do Sūji</comment>
    <icon name="application-x-suji"/>
    <glob pattern="*.suji"/>
  </mime-type>
</mime-info>
FIM

# Menu de aplicativos
mkdir -p "$APPS"
cat > "$APPS/suji-editor.desktop" <<FIM
[Desktop Entry]
Type=Application
Name=Sūji Editor
GenericName=Editor de cifras
Comment=Gera cifras (letra + acordes) a partir de um áudio ou link e exporta em PDF
Exec=$DEST/suji-editor %f
Icon=suji-editor
Terminal=false
Categories=AudioVideo;Audio;Music;
MimeType=application/x-suji;
StartupWMClass=suji-editor
Keywords=cifra;acordes;música;violão;
FIM

update-mime-database "$MIME" >/dev/null 2>&1 || true
update-desktop-database "$APPS" >/dev/null 2>&1 || true
xdg-mime default suji-editor.desktop application/x-suji 2>/dev/null || true
gtk-update-icon-cache -q "$ICONES" 2>/dev/null || true
command -v kbuildsycoca6 >/dev/null && kbuildsycoca6 >/dev/null 2>&1 || true
command -v kbuildsycoca5 >/dev/null && kbuildsycoca5 >/dev/null 2>&1 || true

# Atalho na Área de Trabalho
AREA="$(xdg-user-dir DESKTOP 2>/dev/null || echo "$HOME/Desktop")"
if [ -d "$AREA" ]; then
  cp "$APPS/suji-editor.desktop" "$AREA/suji-editor.desktop"
  chmod +x "$AREA/suji-editor.desktop"
  gio set "$AREA/suji-editor.desktop" metadata::trusted true 2>/dev/null || true
fi

# Pasta das cifras (só pergunta na primeira instalação; depois troca em ⚙ Configurações)
ATUAL="$("$DEST/.venv/bin/python" -c 'from suji_editor import pastas; print(pastas.cifras())')"
if [ -z "$PASTA" ] && [ ! -f "$HOME/.suji/config.json" ]; then
  if command -v kdialog >/dev/null; then
    PASTA="$(kdialog --title 'Sūji: pasta das cifras' --getexistingdirectory "$(dirname "$ATUAL")" 2>/dev/null || true)"
  elif command -v zenity >/dev/null; then
    PASTA="$(zenity --file-selection --directory --title='Sūji: pasta das cifras' --filename="$(dirname "$ATUAL")/" 2>/dev/null || true)"
  fi
  [ -n "$PASTA" ] && [ "$(basename "$PASTA")" != "Cifras" ] && PASTA="$PASTA/Cifras"
fi
PASTA="${PASTA:-$ATUAL}"
"$DEST/.venv/bin/python" -m suji_editor.pastas --definir "$PASTA" --mover

echo
echo "=== Pronto! Sūji Editor $VERSAO instalado. ==="
echo "Abra pelo menu de aplicativos ou pelo atalho na Área de Trabalho."
echo "Para desinstalar: $DEST/desinstalar.sh (as cifras não são apagadas)."
