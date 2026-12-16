"""Onde o Sūji guarda as coisas."""

from __future__ import annotations

import json
import os
import shutil
import sys
from pathlib import Path


def documentos() -> Path:
    """A pasta Documentos que o usuário enxerga (no Windows, inclusive se estiver no OneDrive)."""
    if sys.platform == "win32":
        try:
            import ctypes
            from ctypes import wintypes

            buf = ctypes.create_unicode_buffer(wintypes.MAX_PATH)
            # CSIDL_PERSONAL = 5 (Meus Documentos), segue o redirecionamento do OneDrive.
            ctypes.windll.shell32.SHGetFolderPathW(None, 5, None, 0, buf)
            if buf.value:
                return Path(buf.value)
        except Exception:
            pass
    else:
        # Linux: a pasta de documentos do usuário (xdg-user-dir respeita o idioma: "Documentos")
        try:
            import subprocess

            r = subprocess.run(["xdg-user-dir", "DOCUMENTS"], capture_output=True, text=True, timeout=3)
            d = Path(r.stdout.strip())
            if r.returncode == 0 and d.is_dir() and d != Path.home():
                return d
        except Exception:
            pass
    for nome in ("Documentos", "Documents"):
        p = Path.home() / nome
        if p.is_dir():
            return p
    return Path.home()


CONFIG = Path.home() / ".suji" / "config.json"
_EXTENSOES = (".json", ".txt", ".pdf", ".json.removido")


def cifras_padrao() -> Path:
    return documentos() / "Suji" / "Cifras"


def _ler_config() -> dict:
    try:
        return json.loads(CONFIG.read_text(encoding="utf-8"))
    except Exception:
        return {}


def cifras() -> Path:
    """Pasta das cifras: a escolhida pelo usuário (instalador ou Configurações), ou a padrão."""
    escolhida = os.environ.get("SUJI_CIFRAS") or _ler_config().get("pasta_cifras")
    p = Path(escolhida) if escolhida else cifras_padrao()
    p.mkdir(parents=True, exist_ok=True)
    return p


def _arquivos_de_cifra(pasta: Path) -> list[Path]:
    return [q for q in pasta.iterdir() if q.is_file() and q.name.endswith(_EXTENSOES)] if pasta.is_dir() else []


def definir_cifras(nova: str | Path, mover: bool = True) -> dict:
    """Troca a pasta das cifras. Com mover=True, leva as cifras da pasta antiga para a nova
    (nunca sobrescreve: se já existe um arquivo com o mesmo nome lá, ele fica na pasta antiga)."""
    nova = Path(nova).expanduser()
    if not nova.is_absolute():
        raise ValueError("Escolha uma pasta completa (ex.: D:\\Musicas\\Cifras).")
    antiga = cifras()
    nova.mkdir(parents=True, exist_ok=True)
    teste = nova / ".suji-teste"
    try:
        teste.write_text("ok", encoding="utf-8")
        teste.unlink()
    except OSError:
        raise ValueError(f"Não consigo gravar em {nova}. Escolha outra pasta.")
    movidos, ficaram = 0, 0
    if mover and antiga.resolve() != nova.resolve():
        for q in _arquivos_de_cifra(antiga):
            destino = nova / q.name
            if destino.exists():
                ficaram += 1
                continue
            shutil.move(str(q), str(destino))
            movidos += 1
    dados = _ler_config()
    dados["pasta_cifras"] = str(nova)
    CONFIG.parent.mkdir(parents=True, exist_ok=True)
    tmp = CONFIG.with_name("config.json.tmp")
    tmp.write_text(json.dumps(dados, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, CONFIG)
    _lembrar_no_windows(nova)
    return {"pasta": str(nova), "movidos": movidos, "ficaram": ficaram}


def _lembrar_no_windows(pasta: Path) -> None:
    """Guarda a escolha também no registro, para o instalador sugerir a mesma pasta numa atualização."""
    if sys.platform != "win32":
        return
    try:
        import winreg

        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, r"Software\Suji") as k:
            winreg.SetValueEx(k, "PastaCifras", 0, winreg.REG_SZ, str(pasta))
    except Exception:
        pass


def uploads() -> Path:
    p = Path.home() / ".suji" / "uploads"
    p.mkdir(parents=True, exist_ok=True)
    return p


def audios() -> Path:
    p = Path.home() / ".suji" / "audios"
    p.mkdir(parents=True, exist_ok=True)
    return p


if __name__ == "__main__":
    # Usado pelo instalador:  python -m suji_editor.pastas --definir "D:\Cifras" [--mover]
    import argparse

    ap = argparse.ArgumentParser()
    ap.add_argument("--definir", required=True)
    ap.add_argument("--mover", action="store_true")
    a = ap.parse_args()
    try:
        r = definir_cifras(a.definir, a.mover)
        print(f"Pasta das cifras: {r['pasta']} ({r['movidos']} arquivos movidos)")
    except ValueError as e:
        print(e)
        sys.exit(2)
