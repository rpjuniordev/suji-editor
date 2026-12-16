"""Abre o Sūji Editor numa janela própria (ou no navegador, se a janela não estiver disponível)."""

from __future__ import annotations

import argparse
import os
import sys
import socket
import threading
import time
import urllib.request
from pathlib import Path


def _porta_livre() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _garantir_saidas() -> None:
    """No pythonw (sem janela preta) não existe console: manda as mensagens para um arquivo de log."""
    import sys
    from pathlib import Path

    if sys.stdout is None or sys.stderr is None:
        log = Path.home() / ".suji" / "editor.log"
        log.parent.mkdir(parents=True, exist_ok=True)
        f = open(log, "a", encoding="utf-8", buffering=1)
        sys.stdout = sys.stdout or f
        sys.stderr = sys.stderr or f


def _limpar_sobras() -> None:
    """Apaga temporários de gerações interrompidas (mais de 6 horas)."""
    import shutil
    from pathlib import Path

    pasta = Path.home() / ".suji" / "trabalho"
    if pasta.is_dir():
        for p in pasta.iterdir():
            try:
                if time.time() - p.stat().st_mtime > 6 * 3600:
                    shutil.rmtree(p, ignore_errors=True)
            except Exception:
                pass


ARQ_PORTA = Path.home() / ".suji" / "editor.porta"
ICONE = Path(__file__).parent / "static" / "suji.ico"


def _avisar_aberto(caminho: str | None) -> bool:
    """Se já existe um Sūji Editor aberto, passa o arquivo para ele. True = pode sair."""
    import json

    try:
        porta = int(ARQ_PORTA.read_text(encoding="utf-8").strip())
        url = f"http://127.0.0.1:{porta}/"
        with urllib.request.urlopen(url + "api/info", timeout=1.5) as r:
            if json.loads(r.read().decode("utf-8")).get("app") != "Sūji Editor":
                return False
        pedido = urllib.request.Request(url + "api/externo", data=json.dumps({"caminho": caminho}).encode(),
                                        headers={"Content-Type": "application/json"}, method="POST")
        urllib.request.urlopen(pedido, timeout=60).read()
        return True
    except Exception:
        return False


def _identidade_windows() -> None:
    """Faz o sistema tratar a janela como "Sūji" (ícone próprio na barra de tarefas), e não como Python."""
    if sys.platform.startswith("linux"):
        try:  # liga a janela ao atalho suji-editor.desktop (ícone certo no KDE/GNOME)
            from qtpy.QtGui import QGuiApplication

            QGuiApplication.setDesktopFileName("suji-editor")
            QGuiApplication.setApplicationName("Sūji Editor")
        except Exception:
            pass
    if sys.platform == "win32":
        try:
            import ctypes

            ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("Rpjunior.Suji.Editor")
        except Exception:
            pass


def _tamanho_janela(webview) -> tuple[int, int, bool]:
    """1400x880 em telas grandes. Em telas menores (ex.: 1366x768) a janela passava da tela e
    ficava torta: nesse caso ela abre maximizada, ocupando a tela certinho."""
    try:
        tela = webview.screens[0]
        lt, at = int(tela.width), int(tela.height)
    except Exception:
        return 1400, 880, False
    if lt < 1500 or at < 960:
        return min(1400, lt - 40), min(880, at - 80), True
    return 1400, 880, False


def _sair() -> None:
    """Janela fechada: cancela uma geração em andamento e encerra o processo de vez, para não
    ficar um Sūji escondido segurando a porta e os arquivos (atrapalharia atualizar)."""
    try:
        from .servidor import _trabalhos, cancelar

        for tid, t in list(_trabalhos.items()):
            if t.get("estado") == "rodando":
                cancelar(tid)
    except Exception:
        pass
    try:
        ARQ_PORTA.unlink(missing_ok=True)
    except Exception:
        pass
    time.sleep(0.8)  # deixa terminar um salvamento que a janela disparou ao fechar
    try:
        sys.stdout.flush()
        sys.stderr.flush()
    except Exception:
        pass
    os._exit(0)


def main() -> None:
    _garantir_saidas()
    _limpar_sobras()
    p = argparse.ArgumentParser(prog="suji-editor")
    p.add_argument("--navegador", action="store_true", help="abrir no navegador em vez de numa janela")
    p.add_argument("--porta", type=int, default=0)
    p.add_argument("arquivo", nargs="?", help="arquivo .suji para abrir (duplo clique no Windows)")
    a = p.parse_args()
    caminho = str(Path(a.arquivo).resolve()) if a.arquivo else None

    # Já tem um Sūji aberto? Manda o arquivo para ele (e traz a janela para a frente) e sai.
    if _avisar_aberto(caminho):
        return

    import uvicorn

    from .servidor import Externo, app, externo

    porta = a.porta or _porta_livre()
    url = f"http://127.0.0.1:{porta}/"
    servidor = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=porta, log_level="warning", use_colors=False))
    threading.Thread(target=servidor.run, daemon=True).start()
    for _ in range(100):
        try:
            urllib.request.urlopen(url + "api/info", timeout=1)
            break
        except Exception:
            time.sleep(0.1)
    try:
        ARQ_PORTA.write_text(str(porta), encoding="utf-8")
    except OSError:
        pass
    if caminho:
        externo(Externo(caminho=caminho))  # a tela abre a música assim que carregar

    if not a.navegador:
        try:
            import webview

            largura, altura, maximizar = _tamanho_janela(webview)
            webview.create_window("Sūji Editor", url, width=largura, height=altura, min_size=(1000, 600),
                                  background_color="#121212", maximized=maximizar)
            _identidade_windows()
            webview.start(icon=str(ICONE) if ICONE.is_file() else None)
            _sair()
        except Exception as e:
            print(f"[sūji] Não consegui abrir a janela própria ({e}); abrindo no navegador.")
    import webbrowser

    webbrowser.open(url)
    print(f"[sūji] Editor aberto em {url}  (feche esta janela para sair)")
    try:
        while True:
            time.sleep(3600)
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
