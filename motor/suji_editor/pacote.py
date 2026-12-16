"""Formato .suji: um arquivo só com a cifra (e, se houver, o áudio), para levar para outro
computador, para o celular/tablet ou para guardar.

Por dentro é um zip comum:
    suji.json   -> {"formato": "suji-pacote", "versao": 1, "app": "...", "criado_em": "..."}
    cifra.json  -> a cifra inteira (letra, acordes com tempos, ficha, preferências)
    audio.mp3   -> opcional
"""

from __future__ import annotations

import json
import os
import re
import shutil
import time
import zipfile
from pathlib import Path

from . import pastas

VERSAO = 1
MAX_CIFRA = 20 * 1024 * 1024     # 20 MB de JSON já é absurdo
MAX_AUDIO = 300 * 1024 * 1024    # trava contra arquivo estragado/malicioso


class ErroPacote(Exception):
    pass


def _versao_app() -> str:
    try:
        from . import __version__
        return f"Sūji {__version__}"
    except Exception:
        return "Sūji"


def criar(cifra: dict, destino: Path, com_audio: bool = True) -> None:
    """Grava o .suji em destino (primeiro em ".parcial", troca o nome só no fim)."""
    c = dict(cifra)
    audio = Path(c.pop("audio", "") or "")
    parcial = destino.with_name(destino.name + ".parcial")
    try:
        with zipfile.ZipFile(parcial, "w", compression=zipfile.ZIP_DEFLATED) as z:
            info = {"formato": "suji-pacote", "versao": VERSAO, "app": _versao_app(),
                    "criado_em": time.strftime("%Y-%m-%d %H:%M:%S"),
                    "tem_audio": bool(com_audio and audio.is_file())}
            z.writestr("suji.json", json.dumps(info, ensure_ascii=False, indent=2))
            z.writestr("cifra.json", json.dumps(c, ensure_ascii=False, indent=2))
            if info["tem_audio"]:
                # mp3 já é comprimido: guardar sem compressão é mais rápido e do mesmo tamanho
                z.write(audio, "audio" + (audio.suffix.lower() or ".mp3"), compress_type=zipfile.ZIP_STORED)
        os.replace(parcial, destino)
    except Exception:
        parcial.unlink(missing_ok=True)
        raise


def _nome_livre(pasta: Path, base: str, ext: str, extras: tuple[str, ...] = ()) -> Path:
    def ocupado(p: Path) -> bool:
        return p.exists() or any(p.with_name(p.name + e).exists() for e in extras)

    p = pasta / f"{base}{ext}"
    n = 2
    while ocupado(p):
        p = pasta / f"{base}_{n}{ext}"
        n += 1
    return p


_IGNORAR = ("audio", "importado_de", "editado_em")


def _assinatura(cifra: dict) -> str:
    return json.dumps({k: v for k, v in cifra.items() if k not in _IGNORAR}, sort_keys=True, ensure_ascii=False)


def _ja_existe(cifra: dict) -> str | None:
    alvo = _assinatura(cifra)
    for p in pastas.cifras().glob("*.json"):
        try:
            if _assinatura(json.loads(p.read_text(encoding="utf-8"))) == alvo:
                return p.stem
        except Exception:
            continue
    return None


def importar(arquivo: Path) -> str:
    """Copia a cifra (e o áudio) de um .suji para a biblioteca. Devolve o nome da cifra.
    Nunca sobrescreve nada: se já existir, ganha "_2", "_3"..."""
    try:
        z = zipfile.ZipFile(arquivo)
    except (zipfile.BadZipFile, OSError):
        raise ErroPacote("Esse arquivo não é um .suji válido (ou está estragado).")
    with z:
        nomes = {i.filename: i for i in z.infolist()}
        if "cifra.json" not in nomes:
            raise ErroPacote("Esse arquivo não tem uma cifra do Sūji dentro.")
        if nomes["cifra.json"].file_size > MAX_CIFRA:
            raise ErroPacote("A cifra dentro desse arquivo é grande demais.")
        try:
            info = json.loads(z.read("suji.json")) if "suji.json" in nomes else {}
        except Exception:
            info = {}
        if info.get("versao", 1) > VERSAO:
            raise ErroPacote("Esse .suji foi feito por uma versão mais nova do Sūji. Atualize o programa.")
        try:
            cifra = json.loads(z.read("cifra.json"))
        except Exception:
            raise ErroPacote("A cifra dentro desse arquivo está estragada.")
        if not isinstance(cifra, dict) or cifra.get("formato") != "suji-cifra":
            raise ErroPacote("Esse arquivo não tem uma cifra do Sūji dentro.")

        # A mesma cifra já está na biblioteca (ex.: dois cliques no mesmo arquivo)? Só abre ela.
        igual = _ja_existe(cifra)
        if igual:
            return igual

        m = cifra.get("metadados") or {}
        texto = f"{m.get('artista')} - {m.get('titulo')}" if m.get("artista") else (m.get("titulo") or arquivo.stem)
        base = re.sub(r"[^\w\-]+", "_", texto, flags=re.UNICODE).strip("_")[:60] or "musica"

        cifra["audio"] = ""
        audios = [n for n in nomes if re.fullmatch(r"audio\.(mp3|wav|m4a|ogg|flac)", n)]
        if audios:
            ia = nomes[audios[0]]
            if ia.file_size > MAX_AUDIO:
                raise ErroPacote("O áudio dentro desse arquivo é grande demais.")
            destino_audio = _nome_livre(pastas.audios(), base, Path(ia.filename).suffix)
            with z.open(ia) as origem, open(destino_audio, "wb") as saida:
                shutil.copyfileobj(origem, saida)
            cifra["audio"] = str(destino_audio)

    m.setdefault("origem", "")
    cifra.setdefault("importado_de", arquivo.name)
    destino = _nome_livre(pastas.cifras(), base, ".json", extras=(".removido",))
    tmp = destino.with_name(destino.name + ".tmp")
    tmp.write_text(json.dumps(cifra, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, destino)
    return destino.stem
