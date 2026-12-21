"""Exporta a cifra para PDF A4 (fundo branco, pronto para imprimir)."""

from __future__ import annotations

from pathlib import Path
from types import SimpleNamespace

from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.utils import simpleSplit
from reportlab.pdfgen import canvas

from suji_motor.alinhamento import linha_de_acordes

def _registrar_fontes() -> dict:
    """Usa fontes do sistema com acentos completos (ū, ç, ã…); se não achar, usa as padrão do PDF."""
    import os

    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    win = Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts"

    def _dejavu(nome: str) -> list[Path]:
        """No Linux a pasta da DejaVu muda: Debian/Ubuntu, Arch/Manjaro/BigLinux e Fedora."""
        base = Path("/usr/share/fonts")
        return [base / d / f"{nome}.ttf" for d in ("truetype/dejavu", "TTF", "dejavu", "dejavu-sans-fonts",
                                                   "dejavu-sans-mono-fonts")]

    candidatos = {
        "sans": [win / "segoeui.ttf", *_dejavu("DejaVuSans")],
        "sans-b": [win / "segoeuib.ttf", *_dejavu("DejaVuSans-Bold")],
        "sans-i": [win / "segoeuii.ttf", *_dejavu("DejaVuSans-Oblique")],
        "mono": [win / "consola.ttf", *_dejavu("DejaVuSansMono")],
        "mono-b": [win / "consolab.ttf", *_dejavu("DejaVuSansMono-Bold")],
    }
    padrao = {"sans": "Helvetica", "sans-b": "Helvetica-Bold", "sans-i": "Helvetica-Oblique",
              "mono": "Courier", "mono-b": "Courier-Bold"}
    fontes = {}
    for chave, caminhos in candidatos.items():
        fontes[chave] = padrao[chave]
        for c in caminhos:
            if c.is_file():
                try:
                    nome = f"Suji-{chave}"
                    pdfmetrics.registerFont(TTFont(nome, str(c)))
                    fontes[chave] = nome
                    break
                except Exception:
                    pass
    return fontes


COR_ACORDE = HexColor("#A15C00")   # âmbar escuro: destaca no papel sem gastar muita tinta
COR_SECAO = HexColor("#555555")
COR_TEXTO = HexColor("#111111")
MARGEM = 18 * mm
TAM = 11
ENTRELINHA = 13.5


def _acordes_da_linha(linha: dict) -> str:
    objs = [SimpleNamespace(nome=a["nome"], pos=a.get("pos", 0), confianca=1.0) for a in linha.get("acordes", [])]
    return linha_de_acordes(objs)


def gerar_pdf(cifra: dict, destino: Path, capo: int = 0) -> Path:
    meta = cifra.get("metadados", {})
    largura, altura = A4
    util = largura - 2 * MARGEM

    # 1) Monta os "blocos" (itens que não podem ser separados entre páginas).
    blocos: list[list[tuple[str, str]]] = []   # cada item: (tipo, texto)
    for ln in cifra.get("linhas", []):
        bloco = [("respiro", "")] if blocos else []
        if ln.get("secao"):
            bloco.append(("secao", f"[{ln['secao']}]"))
        if ln.get("tipo") == "instrumental":
            from reportlab.pdfbase.pdfmetrics import stringWidth

            Ft = _registrar_fontes()
            tem_rotulo = bool(bloco and bloco[-1][0] == "secao")
            rotulo = bloco[-1][1] if tem_rotulo else ""
            recuo = (stringWidth(rotulo, Ft["sans-b"], 10) + 8) if tem_rotulo else 0
            # Quebra a sequência de acordes em várias linhas se passar da margem.
            linhas_ac, atual = [], ""
            for a in ln.get("acordes", []):
                teste = (atual + "  " + a["nome"]).strip()
                if atual and stringWidth(teste, Ft["mono-b"], TAM) > util - recuo:
                    linhas_ac.append(atual)
                    atual = a["nome"]
                else:
                    atual = teste
            if atual:
                linhas_ac.append(atual)
            linhas_ac = linhas_ac or [""]
            if tem_rotulo:
                bloco[-1] = ("secao_acordes", (rotulo, linhas_ac[0]))
            else:
                bloco.append(("acordes_cont", (0, linhas_ac[0])))
            for resto in linhas_ac[1:]:
                bloco.append(("acordes_cont", (recuo, resto)))
            bloco.append(("espaco", ""))
        else:
            if ln.get("acordes"):
                bloco.append(("acordes", _acordes_da_linha(ln)))
            bloco.append(("letra", ln.get("texto", "")))
        blocos.append(bloco)

    # 2) Distribui os blocos nas páginas.
    topo_primeira = altura - MARGEM - 62
    topo = altura - MARGEM
    paginas: list[list[list[tuple[str, str]]]] = [[]]
    y = topo_primeira
    for bloco in blocos:
        h = sum(4 if t == "respiro" else ENTRELINHA for t, _ in bloco) + (6 if any(t.startswith("secao") for t, _ in bloco) else 0)
        if y - h < MARGEM + 20:
            paginas.append([])
            y = topo
        paginas[-1].append(bloco)
        y -= h
    notas = (meta.get("notas") or "").strip()

    F = _registrar_fontes()
    # Notas de rodapé: centralizadas no pé da última página (quebradas na largura útil).
    linhas_notas: list[str] = []
    for parte in notas.splitlines():
        linhas_notas += simpleSplit(parte, F["sans-i"], 9.5, util) or [""]
    alt_notas = (len(linhas_notas) * 12 + 14) if linhas_notas else 0
    if alt_notas:
        def altura_blocos(pag, primeira):
            return sum(sum(4 if t == "respiro" else ENTRELINHA for t, _ in b) + (6 if any(t.startswith("secao") for t, _ in b) else 0) for b in pag)
        def sobra(i):
            return (topo_primeira if i == 0 else topo) - altura_blocos(paginas[i], i == 0) - (MARGEM + 20)
        # Se a última folha não tem espaço, leva os últimos blocos (nunca só as notas) para uma folha nova.
        if sobra(len(paginas) - 1) < alt_notas:
            nova: list = []
            while paginas[-1] and sobra(len(paginas) - 1) < alt_notas:
                nova.insert(0, paginas[-1].pop())
            if not paginas[-1]:
                paginas.pop()
            paginas.append(nova)
    # 3) Desenha.
    c = canvas.Canvas(str(destino), pagesize=A4)
    c.setTitle(f"{meta.get('titulo', '')} - {meta.get('artista', '')}")
    c.setAuthor("Suji")
    total = len(paginas)
    for n, pagina in enumerate(paginas, 1):
        y = topo
        if n == 1:
            c.setFillColor(COR_TEXTO)
            c.setFont(F["sans-b"], 20)
            c.drawString(MARGEM, y - 18, meta.get("titulo", "") or "Sem título")
            c.setFont(F["sans"], 13)
            c.setFillColor(COR_SECAO)
            c.drawString(MARGEM, y - 36, meta.get("artista", ""))
            info = []
            if meta.get("tom"):
                info.append(f"Tom: {meta['tom']}")
            if meta.get("bpm"):
                info.append(f"BPM: {meta['bpm']:g}" if isinstance(meta["bpm"], (int, float)) else f"BPM: {meta['bpm']}")
            if capo:
                info.append(f"Capotraste na {capo}ª casa")
            c.setFont(F["sans"], 10)
            c.drawString(MARGEM, y - 52, "   ·   ".join(info))
            c.setStrokeColor(HexColor("#DDDDDD"))
            c.line(MARGEM, y - 58, largura - MARGEM, y - 58)
            y = topo_primeira
        for bloco in pagina:
            if any(t.startswith("secao") for t, _ in bloco):
                y -= 6
            for tipo, texto in bloco:
                if tipo == "respiro":
                    y -= 4
                    continue
                y -= ENTRELINHA
                if tipo == "espaco":
                    continue
                if tipo == "secao":
                    c.setFont(F["sans-b"], 10)
                    c.setFillColor(COR_SECAO)
                    c.drawString(MARGEM, y, texto)
                elif tipo == "secao_acordes":
                    rotulo, nomes = texto
                    c.setFont(F["sans-b"], 10)
                    c.setFillColor(COR_SECAO)
                    c.drawString(MARGEM, y, rotulo)
                    larg = c.stringWidth(rotulo, F["sans-b"], 10) + 8
                    c.setFont(F["mono-b"], TAM)
                    c.setFillColor(COR_ACORDE)
                    c.drawString(MARGEM + larg, y, nomes)
                elif tipo == "acordes_cont":
                    c.setFont(F["mono-b"], TAM)
                    c.setFillColor(COR_ACORDE)
                    c.drawString(MARGEM + texto[0], y, texto[1])
                else:
                    fonte = F["mono-b"] if tipo == "acordes" else F["mono"]
                    tam = TAM
                    while c.stringWidth(texto, fonte, tam) > util and tam > 7:
                        tam -= 0.5
                    c.setFont(fonte, tam)
                    c.setFillColor(COR_ACORDE if tipo == "acordes" else COR_TEXTO)
                    c.drawString(MARGEM, y, texto)
        if n == total and linhas_notas:
            yn = MARGEM + 10 + (len(linhas_notas) - 1) * 12
            c.setStrokeColor(HexColor("#DDDDDD"))
            c.line(largura / 2 - 40, yn + 14, largura / 2 + 40, yn + 14)
            c.setFont(F["sans-i"], 9.5)
            c.setFillColor(COR_SECAO)
            for parte in linhas_notas:
                c.drawCentredString(largura / 2, yn, parte)
                yn -= 12
        c.setFont(F["sans"], 8)
        c.setFillColor(HexColor("#999999"))
        c.drawRightString(largura - MARGEM, MARGEM - 6, f"Sūji  ·  {n}/{total}")
        c.showPage()
    c.save()
    return destino
