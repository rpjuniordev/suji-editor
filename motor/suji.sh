#!/usr/bin/env bash
# Uso: ./suji.sh <arquivo de áudio | link do YouTube> [opções]
cd "$(dirname "$0")"
ENTRADA="$1"; shift || true
[ -z "$ENTRADA" ] && read -rp "Caminho do áudio ou link do YouTube: " ENTRADA
SAIDA="${SUJI_SAIDA:-$HOME/Documentos/Suji/Cifras}"
.venv/bin/python -m suji_motor "$ENTRADA" --saida "$SAIDA" "$@" && echo "Cifras em: $SAIDA"
