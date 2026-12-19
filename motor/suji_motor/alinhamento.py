"""Encaixa cada acorde na sílaba da letra em que ele começa e monta a cifra em cascata."""

from __future__ import annotations

from dataclasses import dataclass, field

from .acordes import Acorde
from .letra import Linha

# Um acorde que começa até este tempo antes do canto já pertence à linha cantada.
ANTECIPACAO = 0.6


@dataclass
class AcordeNaLinha:
    nome: str
    pos: int            # coluna (caractere) da letra sobre a qual o acorde fica
    inicio: float
    fim: float
    confianca: float
    alternativa: str = ""


@dataclass
class LinhaCifra:
    tipo: str            # "letra" ou "instrumental"
    texto: str
    inicio: float
    fim: float
    acordes: list[AcordeNaLinha] = field(default_factory=list)
    secao: str = ""      # ex.: "Intro", "Instrumental", "Final" (o editor permite renomear)


def _silabas(palavra: str, idioma: str) -> list[str]:
    import pyphen

    lang = {"pt": "pt_BR", "en": "en_US", "es": "es"}.get(idioma or "pt", idioma or "pt_BR")
    try:
        partes = pyphen.Pyphen(lang=lang).inserted(palavra).split("-")
    except KeyError:
        partes = [palavra]
    return [p for p in partes if p] or [palavra]


def _coluna_no_tempo(linha: Linha, t: float, idioma: str) -> int:
    """Coluna da letra (em caracteres) que está sendo cantada no instante t."""
    coluna = 0
    palavras = linha.palavras
    alvo = 0
    for i, p in enumerate(palavras):
        if t >= p.inicio:
            alvo = i
    for p in palavras[:alvo]:
        coluna += len(p.texto) + 1
    p = palavras[alvo]
    if t <= p.inicio:
        return coluna
    # Distribui a duração da palavra entre as sílabas, proporcional ao tamanho de cada uma.
    silabas = _silabas(p.texto, idioma)
    duracao = max(p.fim - p.inicio, 1e-3)
    frac = min((t - p.inicio) / duracao, 0.999)
    total = sum(len(s) for s in silabas)
    acumulado = 0
    for s in silabas:
        if frac < (acumulado + len(s)) / total:
            return coluna + acumulado
        acumulado += len(s)
    return coluna + acumulado - len(silabas[-1])


def montar(linhas: list[Linha], acordes: list[Acorde], idioma: str = "pt") -> list[LinhaCifra]:
    cifra: list[LinhaCifra] = []
    restantes = list(acordes)
    instrumental: list[Acorde] = []
    soando: Acorde | None = None

    def fechar_instrumental():
        if instrumental:
            cifra.append(LinhaCifra(
                "instrumental", "", instrumental[0].inicio, instrumental[-1].fim,
                [AcordeNaLinha(a.nome, 0, a.inicio, a.fim, a.confianca, a.alternativa) for a in instrumental],
            ))
            instrumental.clear()

    for i, linha in enumerate(linhas):
        # Acordes tocados antes de a voz entrar nesta linha formam um trecho instrumental.
        while restantes and restantes[0].inicio < linha.inicio - ANTECIPACAO:
            soando = restantes.pop(0)
            instrumental.append(soando)
        fechar_instrumental()

        proxima = linhas[i + 1].inicio - ANTECIPACAO if i + 1 < len(linhas) else float("inf")
        # Pausa curta até a próxima linha: os acordes dela ficam no fim desta linha.
        # Pausa longa (>= 4 s): viram trecho instrumental.
        limite = proxima if proxima - linha.fim < 4 else linha.fim + 0.3
        lc = LinhaCifra("letra", linha.texto, linha.inicio, linha.fim)
        # Acorde que vem soando de antes e continua quando a voz entra: aparece no começo da
        # linha, para a linha não ficar sem acorde (ex.: "Um trono vazio" sobre o G da intro).
        if soando and soando.fim > linha.inicio + 0.3 and not (restantes and restantes[0].inicio <= linha.inicio + 0.6):
            fim = min(soando.fim, restantes[0].inicio) if restantes else soando.fim
            lc.acordes.append(AcordeNaLinha(soando.nome, 0, linha.inicio, fim, soando.confianca, soando.alternativa))
        while restantes and restantes[0].inicio < limite:
            a = restantes.pop(0)
            if a.inicio <= linha.fim:
                pos = _coluna_no_tempo(linha, a.inicio, idioma)
            else:
                pos = len(linha.texto) + 1
            lc.acordes.append(AcordeNaLinha(a.nome, pos, a.inicio, a.fim, a.confianca, a.alternativa))
            soando = a
        cifra.append(lc)
    instrumental.extend(restantes)
    fechar_instrumental()
    _rotular_secoes(cifra)
    return cifra


def _rotular_secoes(cifra: list[LinhaCifra]) -> None:
    letras = [i for i, l in enumerate(cifra) if l.tipo == "letra"]
    for i, l in enumerate(cifra):
        if l.tipo != "instrumental":
            continue
        if not letras or i < letras[0]:
            l.secao = "Intro"
        elif i > letras[-1]:
            l.secao = "Final"
        else:
            l.secao = "Instrumental"


def linha_de_acordes(acordes: list[AcordeNaLinha], marcar_duvida: bool = False, limiar: float = 0.5) -> str:
    """Monta a linha de acordes; se dois acordes colidirem, empurra o seguinte para a direita."""
    saida = ""
    for a in acordes:
        nome = a.nome + ("?" if marcar_duvida and a.confianca < limiar else "")
        pos = max(a.pos, len(saida) + 1 if saida else 0)
        saida = saida.ljust(pos) + nome
    return saida.rstrip()


def para_texto(cifra: list[LinhaCifra], cabecalho: list[str] | None = None, marcar_duvida: bool = False) -> str:
    partes = list(cabecalho or [])
    if partes:
        partes.append("")
    for l in cifra:
        if l.tipo == "instrumental":
            nomes = "  ".join(a.nome + ("?" if marcar_duvida and a.confianca < 0.5 else "") for a in l.acordes)
            partes += ["", f"[{l.secao}] {nomes}", ""]
        else:
            if l.acordes:
                partes.append(linha_de_acordes(l.acordes, marcar_duvida))
            partes.append(l.texto)
    texto = "\n".join(partes)
    while "\n\n\n" in texto:
        texto = texto.replace("\n\n\n", "\n\n")
    return texto.strip() + "\n"
