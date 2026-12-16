"""Separa a voz do acompanhamento com o Demucs (MIT).

A voz isolada melhora muito a transcrição da letra; o acompanhamento sem voz
melhora a detecção dos acordes.
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path


# O Demucs desloca o áudio por um valor sorteado antes de separar ("shifts"). Fixamos a semente
# para o resultado ser sempre o mesmo, 1 passada por padrão (2 com --preciso).
_EXECUTAR_COM_SEMENTE = (
    "import random, sys, numpy, torch; random.seed(0); numpy.random.seed(0); torch.manual_seed(0); "
    "from demucs.separate import main; main(sys.argv[1:])"
)


def separar_voz(wav: Path, pasta: Path, modelo: str = "htdemucs", deslocamentos: int = 1,
                ao_avancar=None) -> tuple[Path, Path]:
    """Roda o Demucs num processo à parte. ao_avancar(fração 0-1) recebe o andamento."""
    import re

    pasta.mkdir(parents=True, exist_ok=True)
    exe = Path(sys.executable)
    extras = {}
    if exe.name.lower() == "pythonw.exe":   # editor sem console no Windows
        exe = exe.with_name("python.exe")
    if sys.platform == "win32":
        extras["creationflags"] = 0x08000000  # CREATE_NO_WINDOW
    log = open(pasta / "demucs.log", "w", encoding="utf-8")
    proc = subprocess.Popen(
        [str(exe), "-c", _EXECUTAR_COM_SEMENTE, "--two-stems", "vocals", "-n", modelo,
         "--shifts", str(deslocamentos), "-o", str(pasta), str(wav)],
        stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.PIPE, **extras,
    )
    # O Demucs mostra uma barra "  37%|████" no stderr: lemos para saber o andamento.
    buf = b""
    while True:
        ch = proc.stderr.read(1)
        if not ch:
            break
        if ch in (b"\r", b"\n"):
            linha = buf.decode("utf-8", "replace")
            log.write(linha + "\n")
            m = re.search(r"(\d{1,3})%\|", linha)
            if m and ao_avancar:
                ao_avancar(int(m.group(1)) / 100)
            buf = b""
        else:
            buf += ch
    proc.wait()
    log.close()
    if proc.returncode != 0:
        raise RuntimeError(f"O Demucs falhou (veja {pasta / 'demucs.log'})")
    base = pasta / modelo / wav.stem
    return base / "vocals.wav", base / "no_vocals.wav"
