#!/usr/bin/env bash
# Instala o motor do Sūji no Linux (uma vez só).
set -e
cd "$(dirname "$0")"
command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | sh
export PATH="$HOME/.local/bin:$PATH"
uv venv --python 3.11 .venv
uv pip install --python .venv/bin/python -e .
echo "=== Instalação concluída! Use: ./suji.sh arquivo.mp3  (ou um link do YouTube) ==="
