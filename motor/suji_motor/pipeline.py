"""Junta as etapas: entrada -> separação de voz -> letra + acordes -> cifra (.json e .txt)."""

from __future__ import annotations

import json
import re
import time
from dataclasses import asdict
from pathlib import Path

from . import acordes as m_acordes
from . import alinhamento, fonte, letra, separacao


# O editor pode registrar uma função aqui para mostrar o andamento na tela.
ao_progresso = None


def _log(msg: str) -> None:
    print(f"[sūji] {msg}", flush=True)
    if ao_progresso:
        try:
            ao_progresso(msg)
        except Exception:
            pass


_ultimo_pct = -1


def _pct(valor: float) -> None:
    """Andamento geral em porcentagem (o editor lê estas linhas para a barra de progresso)."""
    global _ultimo_pct
    v = max(0, min(100, int(valor)))
    if v != _ultimo_pct:
        _ultimo_pct = v
        print(f"[sūji] PROGRESSO {v}", flush=True)


def _nome_arquivo(texto: str) -> str:
    return re.sub(r"[^\w\-]+", "_", texto, flags=re.UNICODE).strip("_")[:60] or "musica"


def transcrever_musica(
    entrada: str,
    pasta_saida: str | Path = "saida",
    idioma: str | None = "pt",
    modelo_letra: str = "large-v3",
    separar: bool = True,
    dispositivo: str = "auto",
    deslocamentos: int = 1,
    manter_temporarios: bool = False,
) -> dict:
    global _ultimo_pct
    _ultimo_pct = -1
    inicio = time.time()
    # Ferramentas instaladas junto com o motor (ex.: deno, usado pelo yt-dlp) ficam na pasta do Python.
    import os
    import sys

    pasta_bin = str(Path(sys.executable).parent)
    if pasta_bin not in os.environ.get("PATH", ""):
        os.environ["PATH"] = pasta_bin + os.pathsep + os.environ.get("PATH", "")
    pasta_saida = Path(pasta_saida).resolve()
    # Arquivos temporários (áudio, voz separada) ficam numa pasta local, fora do OneDrive.
    trabalho = Path.home() / ".suji" / "trabalho" / time.strftime("%Y%m%d-%H%M%S")

    _log("1/5 Preparando o áudio…")
    _pct(1)
    wav, meta = fonte.preparar(entrada, trabalho, ao_avancar=lambda f: _pct(1 + 4 * f))
    _pct(6)

    if separar:
        _log("2/5 Separando a voz dos instrumentos (Demucs)…")
        voz, acomp = separacao.separar_voz(wav, trabalho / "separado", deslocamentos=deslocamentos,
                                           ao_avancar=lambda f: _pct(6 + 34 * f))
    else:
        voz, acomp = wav, wav

    _log("3/5 Detectando acordes, tom e BPM…")
    _pct(40)
    # Esta etapa não informa andamento: avançamos devagar até 58% enquanto ela roda.
    import threading

    fim_acordes = threading.Event()

    def _relogio():
        v = 40.0
        while not fim_acordes.wait(3):
            v = min(58.0, v + 1.0)
            _pct(v)

    threading.Thread(target=_relogio, daemon=True).start()
    lista_acordes, tom, bpm = m_acordes.detectar(acomp, mix=wav)
    fim_acordes.set()
    _pct(60)
    meta.tom, meta.bpm = tom, bpm
    meta.auto += ["tom", "bpm"]

    _log(f"4/5 Transcrevendo a letra (Whisper {modelo_letra})…")
    linhas = letra.transcrever(voz, idioma=idioma, modelo=modelo_letra, dispositivo=dispositivo,
                               ao_avancar=lambda f: _pct(60 + 35 * f))
    _pct(95)

    _log("5/5 Encaixando os acordes nas sílabas…")
    _pct(96)
    cifra = alinhamento.montar(linhas, lista_acordes, idioma or "pt")

    resultado = {
        "formato": "suji-cifra",
        "versao": 1,
        "metadados": asdict(meta),
        "linhas": [asdict(l) for l in cifra],
        "acordes_brutos": [
            {"nome": a.nome, "inicio": a.inicio, "fim": a.fim, "confianca": a.confianca,
             "alternativa": a.alternativa, "rotulo": a.rotulo_original}
            for a in lista_acordes
        ],
        "possivel_letra": list(letra.descartados),
        "audio": "",
    }

    nome = _nome_arquivo(f"{meta.artista} - {meta.titulo}" if meta.artista else meta.titulo)
    # Guarda o áudio em MP3 (uns 4 MB) para o editor tocar os trechos, e apaga os temporários (~140 MB).
    import shutil
    import subprocess

    pasta_audios = Path.home() / ".suji" / "audios"
    pasta_audios.mkdir(parents=True, exist_ok=True)
    mp3 = pasta_audios / f"{nome}.mp3"
    n = 2
    while mp3.exists():  # nunca troca o áudio de uma cifra que já existe
        mp3 = pasta_audios / f"{nome}_{n}.mp3"
        n += 1
    subprocess.run([fonte.ffmpeg(), "-y", "-loglevel", "error", "-i", str(wav), "-b:a", "160k", str(mp3)], check=True)
    resultado["audio"] = str(mp3)
    if not manter_temporarios:
        shutil.rmtree(trabalho, ignore_errors=True)

    base = pasta_saida / _nome_arquivo(f"{meta.artista} - {meta.titulo}" if meta.artista else meta.titulo)
    # Nunca sobrescreve uma cifra que já existe (ela pode ter sido editada): usa "_2", "_3"…
    def _ocupado(b: Path) -> bool:  # ".json.removido" = tirada da lista, mas ainda no disco
        return b.with_suffix(".json").exists() or b.with_name(b.name + ".json.removido").exists()

    if _ocupado(base):
        n = 2
        while _ocupado(base.with_name(f"{base.name}_{n}")):
            n += 1
        base = base.with_name(f"{base.name}_{n}")
    pasta_saida.mkdir(parents=True, exist_ok=True)
    base.with_suffix(".json").write_text(json.dumps(resultado, ensure_ascii=False, indent=2), encoding="utf-8")
    cabecalho = [meta.titulo, meta.artista, f"Tom: {tom}   BPM: {bpm}"]
    base.with_suffix(".txt").write_text(
        alinhamento.para_texto(cifra, [c for c in cabecalho if c]), encoding="utf-8"
    )
    duvidosos = sum(1 for a in lista_acordes if a.confianca < 0.5)
    _log(
        f"Pronto em {time.time() - inicio:.0f} s: {len(linhas)} linhas, {len(lista_acordes)} acordes "
        f"({duvidosos} duvidosos). Arquivos: {base}.txt e {base}.json"
    )
    _pct(100)
    resultado["arquivos"] = [str(base.with_suffix(".txt")), str(base.with_suffix(".json"))]
    return resultado
