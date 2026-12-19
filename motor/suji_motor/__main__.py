"""Uso: python -m suji_motor <arquivo.mp3 | link> [--saida pasta] [--idioma pt] [--modelo large-v3]"""

import argparse

from .pipeline import transcrever_musica


def main() -> None:
    p = argparse.ArgumentParser(prog="suji", description="Gera a cifra (letra + acordes) de uma música.")
    p.add_argument("entrada", help="arquivo de áudio (mp3, wav, m4a…) ou link do YouTube")
    p.add_argument("--saida", default="saida", help="pasta onde salvar a cifra (padrão: ./saida)")
    p.add_argument("--idioma", default="pt", help="idioma da letra: pt, en, es… ou 'auto' (padrão: pt)")
    p.add_argument("--modelo", default="large-v3",
                   help="modelo do Whisper: tiny, base, small, medium, large-v3, turbo (maior = mais preciso e mais lento)")
    p.add_argument("--sem-separacao", action="store_true", help="não separar a voz (mais rápido, menos preciso)")
    p.add_argument("--preciso", action="store_true",
                   help="separação da voz em 2 passadas (mais lenta)")
    p.add_argument("--manter-temporarios", action="store_true", help="não apagar a voz separada etc. (para testes)")
    p.add_argument("--dispositivo", default="auto", help="auto, cpu ou cuda (placa de vídeo NVIDIA)")
    a = p.parse_args()
    transcrever_musica(
        a.entrada, a.saida, None if a.idioma == "auto" else a.idioma, a.modelo, not a.sem_separacao, a.dispositivo,
        2 if a.preciso else 1, a.manter_temporarios,
    )


if __name__ == "__main__":
    main()
