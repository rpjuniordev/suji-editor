"""Servidor local do editor: a interface (HTML) conversa com o motor por aqui."""

from __future__ import annotations

import json
import os
import re
import shutil
import threading
import time
import traceback
import uuid
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from suji_motor import alinhamento
from suji_motor.alinhamento import AcordeNaLinha, LinhaCifra

from . import pacote, pastas
from .pdf import gerar_pdf

ESTATICO = Path(__file__).parent / "static"
app = FastAPI(title="Sūji Editor")

_NOME_OK = re.compile(r"^[\w\-. ]+$", re.UNICODE)


def _arquivo(nome: str) -> Path:
    """Caminho seguro do .json de uma cifra (sem permitir sair da pasta)."""
    if not _NOME_OK.match(nome) or ".." in nome:
        raise HTTPException(400, "nome inválido")
    return pastas.cifras() / f"{nome}.json"


# ---------------------------------------------------------------- biblioteca

@app.get("/api/cifras")
def listar():
    itens = []
    for p in sorted(pastas.cifras().glob("*.json"), key=lambda x: x.stat().st_mtime, reverse=True):
        try:
            dados = json.loads(p.read_text(encoding="utf-8"))
            if dados.get("formato") != "suji-cifra":
                continue
            m = dados.get("metadados", {})
            itens.append({"nome": p.stem, "titulo": m.get("titulo", p.stem), "artista": m.get("artista", ""),
                          "tom": m.get("tom", ""), "modificado": p.stat().st_mtime})
        except Exception:
            continue
    return itens


@app.get("/api/cifras/{nome}")
def abrir(nome: str):
    p = _arquivo(nome)
    if not p.exists():
        raise HTTPException(404, "cifra não encontrada")
    return json.loads(p.read_text(encoding="utf-8"))


def _texto(cifra: dict) -> str:
    linhas = [
        LinhaCifra(l.get("tipo", "letra"), l.get("texto", ""), l.get("inicio", 0), l.get("fim", 0),
                   [AcordeNaLinha(a["nome"], a.get("pos", 0), a.get("inicio", 0), a.get("fim", 0),
                                  a.get("confianca", 1)) for a in l.get("acordes", [])],
                   l.get("secao", ""))
        for l in cifra.get("linhas", [])
    ]
    m = cifra.get("metadados", {})
    cab = [m.get("titulo", ""), m.get("artista", ""), f"Tom: {m.get('tom', '')}   BPM: {m.get('bpm', '')}"]
    return alinhamento.para_texto(linhas, [c for c in cab if c])


@app.put("/api/cifras/{nome}")
def salvar(nome: str, cifra: dict):
    p = _arquivo(nome)
    cifra["formato"] = "suji-cifra"
    cifra["editado_em"] = time.strftime("%Y-%m-%d %H:%M:%S")
    tmp = p.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(cifra, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(p)
    p.with_suffix(".txt").write_text(_texto(cifra), encoding="utf-8")
    return {"ok": True, "nome": nome}


def _dentro(pasta: Path, arquivo: Path) -> bool:
    try:
        return arquivo.resolve().parent == pasta.resolve()
    except OSError:
        return False


def _audio_em_uso(audio: Path, base: Path, exceto: Path) -> bool:
    """O áudio é usado por outra cifra (inclusive as tiradas da lista, ".json.removido")?"""
    alvo = audio.resolve()
    for o in [*base.glob("*.json"), *base.glob("*.json.removido")]:
        if o == exceto:
            continue
        try:
            outro = json.loads(o.read_text(encoding="utf-8")).get("audio") or ""
        except Exception:
            return True  # na dúvida, não apaga o áudio
        if outro and Path(outro).resolve() == alvo:
            return True
    return False


@app.delete("/api/cifras/{nome}")
def excluir(nome: str, arquivos: bool = False):
    """arquivos=False: só tira da lista (renomeia para .json.removido; para voltar, basta tirar o
    ".removido"). arquivos=True: cifra, texto, PDF e áudio vão para a Lixeira do Windows."""
    p = _arquivo(nome)
    base = pastas.cifras()
    # Trava de segurança: só mexe em cifra que esteja direto dentro da pasta das cifras.
    if not p.is_file() or not _dentro(base, p):
        raise HTTPException(404, "Essa música não está na pasta das cifras.")
    try:
        dados = json.loads(p.read_text(encoding="utf-8"))
    except Exception:
        dados = {}
    if dados.get("formato") != "suji-cifra":
        raise HTTPException(400, "Esse arquivo não é uma cifra do Sūji.")
    if not arquivos:
        try:
            p.rename(p.with_name(p.name + ".removido"))
        except OSError as e:
            raise HTTPException(500, f"Não consegui tirar a música da lista: {e}")
        return {"ok": True}

    from send2trash import send2trash

    alvos = [q for q in (p, p.with_suffix(".txt"), p.with_suffix(".pdf")) if q.is_file() and _dentro(base, q)]
    audio = Path(dados.get("audio") or "")
    if audio.is_file() and _dentro(pastas.audios(), audio):
        # o mesmo áudio pode servir a outra cifra (ex.: "Nome_2"): só manda se ninguém mais usa
        if not _audio_em_uso(audio, base, p):
            alvos.append(audio)
    try:
        for q in alvos:
            send2trash(str(q))
    except Exception as e:
        raise HTTPException(500, f"Não consegui mandar para a Lixeira: {e}")
    return {"ok": True}


@app.get("/api/audio/{nome}")
def audio(nome: str):
    dados = abrir(nome)
    caminho = Path(dados.get("audio") or "")
    if not caminho.is_file():
        raise HTTPException(404, "áudio não encontrado")
    return FileResponse(caminho)


class OpcoesPdf(BaseModel):
    capo: int = 0
    cifra: dict | None = None   # versão na tela (ex.: com transposição/simplificação aplicadas)


def nome_sugerido(titulo: str, ext: str = "pdf") -> str:
    """Tira do nome os caracteres que o Windows não aceita."""
    limpo = "".join("-" if (ord(c) < 32 or c in '/\\:*?"<>|') else c for c in titulo)
    limpo = limpo.strip().rstrip(".").strip()
    return f"{limpo or 'musica'}.{ext}"


def _janela():
    """A janela do pywebview (None no modo navegador)."""
    try:
        import webview
        return webview.windows[0] if webview.windows else None
    except Exception:
        return None


def _tipo_dialogo(qual: str):
    import webview
    fd = getattr(webview, "FileDialog", None)
    if fd is not None:
        return getattr(fd, qual)
    return {"SAVE": webview.SAVE_DIALOG, "OPEN": webview.OPEN_DIALOG, "FOLDER": webview.FOLDER_DIALOG}[qual]


def _escolher_destino(sugerido: str, descricao: str = "Arquivo PDF (*.pdf)") -> Path | None:
    """Janela "Salvar como" do Windows (pywebview). Sem janela (modo navegador), salva na pasta
    das cifras. Devolve None se a pessoa cancelar."""
    janela = _janela()
    if janela is None:
        return pastas.cifras() / sugerido
    ext = Path(sugerido).suffix
    escolha = janela.create_file_dialog(_tipo_dialogo("SAVE"), directory=str(pastas.documentos()),
                                        save_filename=sugerido, file_types=(descricao,))
    if not escolha:
        return None
    destino = Path(escolha[0] if isinstance(escolha, (list, tuple)) else escolha)
    if destino.suffix.lower() != ext:
        destino = destino.with_name(destino.name + ext)
    return destino


_exportando = threading.Lock()


@app.post("/api/exportar/{nome}")
def exportar(nome: str, op: OpcoesPdf):
    """Exporta o PDF A4 com "Salvar como". Grava em ".parcial" e só no fim troca o nome,
    para um erro no meio não estragar um PDF que já existia."""
    if not _exportando.acquire(blocking=False):
        raise HTTPException(409, "Já tem uma exportação em andamento.")
    try:
        cifra = op.cifra or abrir(nome)
        titulo = cifra.get("metadados", {}).get("titulo") or nome
        destino = _escolher_destino(nome_sugerido(titulo))
        if destino is None:
            return {"ok": True, "caminho": None}
        parcial = destino.with_name(destino.name + ".parcial")
        try:
            gerar_pdf(cifra, parcial, op.capo)
            os.replace(parcial, destino)
        except PermissionError:
            parcial.unlink(missing_ok=True)
            raise HTTPException(500, f"Não consegui gravar {destino.name}. Se ele estiver aberto em outro programa, feche e tente de novo.")
        except HTTPException:
            raise
        except Exception as e:
            parcial.unlink(missing_ok=True)
            raise HTTPException(500, f"Não consegui exportar: {e}")
        return {"ok": True, "caminho": str(destino)}
    finally:
        _exportando.release()


@app.post("/api/abrir-pasta")
def abrir_pasta(nome: str | None = None):
    import subprocess
    import sys

    alvo = _arquivo(nome).with_suffix(".pdf") if nome else pastas.cifras()
    if sys.platform == "win32":
        if alvo.is_file():
            subprocess.Popen(["explorer", "/select,", str(alvo)])
        else:
            subprocess.Popen(["explorer", str(alvo)])
    else:
        subprocess.Popen(["xdg-open", str(alvo.parent if alvo.is_file() else alvo)])
    return {"ok": True}


# ---------------------------------------------------------------- transcrição

_trabalhos: dict[str, dict] = {}
_trava = threading.Lock()   # um de cada vez: duas transcrições juntas disputam o processador


class Pedido(BaseModel):
    entrada: str
    idioma: str = "pt"
    modelo: str = "large-v3"


@app.post("/api/upload")
async def upload(arquivo: UploadFile = File(...)):
    nome = re.sub(r"[^\w\-. ]+", "_", arquivo.filename or "audio")
    destino = pastas.uploads() / nome
    with destino.open("wb") as f:
        shutil.copyfileobj(arquivo.file, f)
    return {"caminho": str(destino)}


ETAPAS = {"1/5": "Etapa 1 de 5 · Preparando o áudio", "2/5": "Etapa 2 de 5 · Separando a voz dos instrumentos",
          "3/5": "Etapa 3 de 5 · Detectando acordes, tom e BPM", "4/5": "Etapa 4 de 5 · Transcrevendo a letra",
          "5/5": "Etapa 5 de 5 · Encaixando os acordes nas sílabas"}


def _rodar(tid: str, pedido: Pedido):
    """Roda o motor num processo separado, com prioridade baixa, para o computador não travar."""
    import os
    import subprocess
    import sys

    t = _trabalhos[tid]
    exe = Path(sys.executable)
    if exe.name.lower() == "pythonw.exe":
        exe = exe.with_name("python.exe")
    cmd = [str(exe), "-u", "-m", "suji_motor", pedido.entrada, "--saida", str(pastas.cifras()),
           "--idioma", pedido.idioma or "auto", "--modelo", pedido.modelo]
    env = dict(os.environ, PYTHONUTF8="1", PYTHONIOENCODING="utf-8")
    # Deixa um núcleo livre para o resto do computador.
    nucleos = max(1, (os.cpu_count() or 2) - 1)
    for var in ("OMP_NUM_THREADS", "MKL_NUM_THREADS", "OPENBLAS_NUM_THREADS"):
        env[var] = str(nucleos)
    extras = {}
    if sys.platform == "win32":
        extras["creationflags"] = 0x08000000 | 0x00004000  # sem janela + prioridade abaixo do normal
    else:
        # Linux: prioridade mais baixa (nice) e grupo próprio, para o Cancelar parar o Demucs junto.
        extras["start_new_session"] = True
        extras["preexec_fn"] = lambda: os.nice(10)
    with _trava:
        t["estado"] = "rodando"
        log = pastas.uploads().parent / "ultima-transcricao.log"
        try:
            proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
                                    env=env, text=True, encoding="utf-8", errors="replace", bufsize=1, **extras)
            t["pid"] = proc.pid
            ultimas = []
            with open(log, "w", encoding="utf-8") as f:
                for linha in proc.stdout:
                    f.write(linha)
                    linha = linha.strip()
                    ultimas = (ultimas + [linha])[-15:]
                    if not linha.startswith("[sūji]"):
                        continue
                    msg = linha[len("[sūji]"):].strip()
                    if msg.startswith("PROGRESSO"):
                        t["porcentagem"] = int(msg.split()[1])
                    elif msg[:3] in ETAPAS:
                        t["mensagem"] = ETAPAS[msg[:3]]
                        t["etapa"] = int(msg[0])
                    elif msg.startswith("Pronto"):
                        m = re.search(r" e (.+\.json)\s*$", msg)
                        if m:
                            t["nome"] = Path(m.group(1)).stem
            proc.wait()
            if proc.returncode == 0 and t.get("nome"):
                t["estado"], t["porcentagem"], t["mensagem"] = "pronto", 100, "Pronto!"
            elif t.get("cancelado"):
                t["estado"], t["erro"] = "erro", "cancelado"
            else:
                t["estado"] = "erro"
                t["erro"] = next((l for l in reversed(ultimas) if "Error" in l or "rro" in l), ultimas[-1] if ultimas else "falhou")
                t["detalhes"] = "\n".join(ultimas)
        except Exception as e:
            t["estado"], t["erro"] = "erro", f"{e}"
            t["detalhes"] = traceback.format_exc()


@app.post("/api/trabalhos/{tid}/cancelar")
def cancelar(tid: str):
    t = _trabalhos.get(tid)
    if not t or t.get("estado") != "rodando" or not t.get("pid"):
        return {"ok": False}
    import signal
    import os

    t["cancelado"] = True
    try:
        if os.name == "nt":
            import subprocess
            subprocess.run(["taskkill", "/PID", str(t["pid"]), "/T", "/F"], capture_output=True)
        else:
            try:
                os.killpg(os.getpgid(t["pid"]), signal.SIGTERM)
            except ProcessLookupError:
                pass
    except Exception:
        pass
    return {"ok": True}


@app.post("/api/transcrever")
def transcrever(pedido: Pedido):
    tid = uuid.uuid4().hex[:10]
    _trabalhos[tid] = {"id": tid, "estado": "na fila", "porcentagem": 0, "mensagem": "Começando…",
                       "entrada": pedido.entrada, "inicio": time.time()}
    threading.Thread(target=_rodar, args=(tid, pedido), daemon=True).start()
    return _trabalhos[tid]


@app.get("/api/trabalhos/{tid}")
def trabalho(tid: str):
    if tid not in _trabalhos:
        raise HTTPException(404)
    t = dict(_trabalhos[tid])
    t["decorrido"] = round(time.time() - t["inicio"])
    return t


@app.get("/api/info")
def info():
    from . import __version__
    return {"app": "Sūji Editor", "versao": __version__, "pasta": str(pastas.cifras())}




@app.exception_handler(Exception)
async def erro_geral(_, exc: Exception):
    return JSONResponse({"detail": str(exc)}, status_code=500)


# ---------------------------------------------------------------- formato .suji

@app.post("/api/exportar-suji/{nome}")
def exportar_suji(nome: str):
    """Exporta a cifra salva (com o áudio) num arquivo .suji, com "Salvar como"."""
    if not _exportando.acquire(blocking=False):
        raise HTTPException(409, "Já tem uma exportação em andamento.")
    try:
        cifra = abrir(nome)
        titulo = cifra.get("metadados", {}).get("titulo") or nome
        destino = _escolher_destino(nome_sugerido(titulo, "suji"), "Arquivo Sūji (*.suji)")
        if destino is None:
            return {"ok": True, "caminho": None}
        try:
            pacote.criar(cifra, destino)
        except PermissionError:
            raise HTTPException(500, f"Não consegui gravar {destino.name}. Se ele estiver aberto em outro programa, feche e tente de novo.")
        except Exception as e:
            raise HTTPException(500, f"Não consegui exportar: {e}")
        return {"ok": True, "caminho": str(destino)}
    finally:
        _exportando.release()


def importar_arquivo(caminho: Path) -> str:
    try:
        nome = pacote.importar(caminho)
    except pacote.ErroPacote as e:
        raise HTTPException(400, str(e))
    p = _arquivo(nome)
    p.with_suffix(".txt").write_text(_texto(json.loads(p.read_text(encoding="utf-8"))), encoding="utf-8")
    return nome


@app.post("/api/abrir-suji")
def abrir_suji():
    """Janela "Abrir" do Windows para escolher um .suji. Sem janela, o navegador manda por upload."""
    janela = _janela()
    if janela is None:
        raise HTTPException(501, "sem janela")
    escolha = janela.create_file_dialog(_tipo_dialogo("OPEN"), directory=str(pastas.documentos()),
                                        file_types=("Arquivo Sūji (*.suji)",))
    if not escolha:
        return {"ok": True, "nome": None}
    caminho = Path(escolha[0] if isinstance(escolha, (list, tuple)) else escolha)
    return {"ok": True, "nome": importar_arquivo(caminho)}


@app.post("/api/importar-suji")
async def importar_upload(arquivo: UploadFile = File(...)):
    destino = pastas.uploads() / f"importar-{uuid.uuid4().hex}.suji"
    try:
        with destino.open("wb") as f:
            shutil.copyfileobj(arquivo.file, f)
        return {"ok": True, "nome": importar_arquivo(destino)}
    finally:
        destino.unlink(missing_ok=True)


# Arquivos abertos com dois cliques enquanto o editor já está aberto: o segundo Sūji manda o
# caminho para cá e fecha; a tela pergunta de tempos em tempos se chegou algo.
_pendentes: list[dict] = []


class Externo(BaseModel):
    caminho: str | None = None


@app.post("/api/abrir-site")
def abrir_site():
    """Abre a página oficial do Sūji no navegador (endereço fixo)."""
    import webbrowser
    webbrowser.open("https://github.com/rpjuniordev/suji-editor")
    return {"ok": True}


@app.post("/api/externo")
def externo(pedido: Externo):
    item = {"nome": None, "erro": None}
    if pedido.caminho:
        try:
            item["nome"] = importar_arquivo(Path(pedido.caminho))
        except HTTPException as e:
            item["erro"] = e.detail
    _pendentes.append(item)
    _trazer_para_frente()
    return {"ok": True}


def _trazer_para_frente() -> None:
    """Traz a janela para a frente sem mudar o tamanho (só desminimiza se estiver minimizada)."""
    j = _janela()
    if j is None:
        return
    try:
        import sys
        if sys.platform == "win32":
            import ctypes
            hwnd = int(str(j.native.Handle))
            u = ctypes.windll.user32
            if u.IsIconic(hwnd):
                u.ShowWindow(hwnd, 9)  # SW_RESTORE: volta ao tamanho que tinha (maximizada continua maximizada)
            u.SetForegroundWindow(hwnd)
            return
    except Exception:
        pass
    try:
        j.on_top = True
        j.on_top = False
    except Exception:
        pass


@app.get("/api/pendentes")
def pendentes():
    itens = list(_pendentes)
    _pendentes.clear()
    return itens



# ---------------------------------------------------------------- configurações

@app.get("/api/config")
def ver_config():
    return {"pasta_cifras": str(pastas.cifras()), "padrao": str(pastas.cifras_padrao()),
            "tem_janela": _janela() is not None}


@app.post("/api/config/escolher-pasta")
def escolher_pasta():
    janela = _janela()
    if janela is None:
        raise HTTPException(501, "sem janela")
    escolha = janela.create_file_dialog(_tipo_dialogo("FOLDER"), directory=str(pastas.cifras()))
    if not escolha:
        return {"pasta": None}
    return {"pasta": str(escolha[0] if isinstance(escolha, (list, tuple)) else escolha)}


class NovaPasta(BaseModel):
    pasta_cifras: str
    mover: bool = True


@app.post("/api/config")
def mudar_config(pedido: NovaPasta):
    if _trava.locked():
        raise HTTPException(409, "Espere a cifra que está sendo gerada terminar para trocar de pasta.")
    try:
        return pastas.definir_cifras(pedido.pasta_cifras.strip(), pedido.mover)
    except ValueError as e:
        raise HTTPException(400, str(e))
    except OSError as e:
        raise HTTPException(500, f"Não consegui trocar de pasta: {e}")


# Por último: a interface (tem que vir depois de todas as rotas /api).
app.mount("/", StaticFiles(directory=ESTATICO, html=True), name="static")
