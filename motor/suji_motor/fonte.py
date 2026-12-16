"""Entrada do motor: arquivo de áudio local ou link (YouTube etc.) -> WAV + metadados."""

from __future__ import annotations

import re
import shutil
import subprocess
from dataclasses import dataclass, field
from pathlib import Path


def ffmpeg() -> str:
    """ffmpeg do sistema, ou o que vem junto com o pacote imageio-ffmpeg (Windows sem instalação)."""
    caminho = shutil.which("ffmpeg")
    if caminho:
        return caminho
    import os
    import sys

    import imageio_ffmpeg

    # Copia o binário com o nome "ffmpeg" e coloca no PATH, para o Demucs e o yt-dlp acharem.
    origem = Path(imageio_ffmpeg.get_ffmpeg_exe())
    pasta = Path.home() / ".suji" / "bin"
    pasta.mkdir(parents=True, exist_ok=True)
    destino = pasta / ("ffmpeg.exe" if sys.platform == "win32" else "ffmpeg")
    if not destino.exists():
        shutil.copy2(origem, destino)
    os.environ["PATH"] = str(pasta) + os.pathsep + os.environ.get("PATH", "")
    return str(destino)


@dataclass
class Metadados:
    titulo: str = ""
    artista: str = ""
    tom: str = ""
    bpm: float | None = None
    notas: str = ""
    origem: str = ""
    # Campos preenchidos automaticamente (para o editor marcar com o selo "auto").
    auto: list[str] = field(default_factory=list)


def eh_link(entrada: str) -> bool:
    return bool(re.match(r"^https?://", entrada.strip(), re.I))


_ENFEITES = re.compile(
    r"\s*[\(\[][^\)\]]*\b(cover|ao vivo|live|oficial|official|clipe|video|vídeo|lyrics?|letra|audio|áudio|"
    r"visualizer|remaster\w*|hd|4k|acústico|acustico)\b[^\)\]]*[\)\]]",
    re.I,
)


def limpar_titulo(titulo: str) -> str:
    """Tira enfeites como '(Cover)', '[Clipe Oficial]', '(Ao Vivo)' do título."""
    return re.sub(r"\s{2,}", " ", _ENFEITES.sub("", titulo)).strip(" -|")


def _separar_titulo(titulo: str, canal: str) -> tuple[str, str]:
    """'Artista - Música (Clipe Oficial)' -> ('Música', 'Artista')."""
    limpo = limpar_titulo(titulo)
    if " - " in limpo:
        artista, musica = limpo.split(" - ", 1)
        return musica.strip(), artista.strip()
    canal = re.sub(r"\s*-\s*Topic$|VEVO$", "", canal or "").strip()
    return limpo, canal


def baixar_link(url: str, pasta: Path, ao_avancar=None) -> tuple[Path, Metadados]:
    import yt_dlp

    pasta.mkdir(parents=True, exist_ok=True)
    opcoes = {
        "format": "bestaudio/best",
        "outtmpl": str(pasta / "original.%(ext)s"),
        "noplaylist": True,
        "quiet": True,
        "ffmpeg_location": ffmpeg(),
        "postprocessors": [{"key": "FFmpegExtractAudio", "preferredcodec": "wav"}],
    }
    if ao_avancar:
        def gancho(d):
            if d.get("status") == "downloading":
                total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
                if total:
                    ao_avancar(min(1.0, d.get("downloaded_bytes", 0) / total))
        opcoes["progress_hooks"] = [gancho]
    with yt_dlp.YoutubeDL(opcoes) as ydl:
        info = ydl.extract_info(url, download=True)

    meta = Metadados(origem=url)
    titulo = info.get("track") or ""
    artista = info.get("artist") or info.get("creator") or ""
    if not titulo:
        titulo, artista_guess = _separar_titulo(info.get("title", ""), info.get("uploader", ""))
        artista = artista or artista_guess
    titulo = limpar_titulo(titulo)
    if titulo:
        meta.titulo = titulo
        meta.auto.append("titulo")
    if artista:
        meta.artista = artista
        meta.auto.append("artista")
    return pasta / "original.wav", meta


def converter_arquivo(caminho: Path, pasta: Path) -> tuple[Path, Metadados]:
    """Converte qualquer áudio para WAV 44.1 kHz e lê as tags (título/artista) se houver."""
    pasta.mkdir(parents=True, exist_ok=True)
    destino = pasta / "original.wav"
    subprocess.run(
        [ffmpeg(), "-y", "-loglevel", "error", "-i", str(caminho), "-ar", "44100", "-ac", "2", str(destino)],
        check=True,
    )
    meta = Metadados(origem=str(caminho))
    tags = {}
    try:
        import mutagen

        arq = mutagen.File(str(caminho), easy=True)
        if arq and arq.tags:
            tags = {k.lower(): (v[0] if isinstance(v, list) else str(v)) for k, v in arq.tags.items()}
    except Exception:
        pass
    meta.titulo = tags.get("title", "")
    meta.artista = tags.get("artist", "")
    for campo in ("titulo", "artista"):
        if getattr(meta, campo):
            meta.auto.append(campo)
    if not meta.titulo:
        meta.titulo = caminho.stem
    return destino, meta


def preparar(entrada: str, pasta: Path, ao_avancar=None) -> tuple[Path, Metadados]:
    if eh_link(entrada):
        return baixar_link(entrada, pasta, ao_avancar)
    return converter_arquivo(Path(entrada), pasta)
