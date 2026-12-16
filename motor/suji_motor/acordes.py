"""Detecção de acordes, tom e BPM.

Acordes: lv-chordia (MIT), ensemble de 5 redes do paper ISMIR 2019
"Large-Vocabulary Chord Transcription via Chord Structure Decomposition".
Confiança: comparação do cromagrama do trecho com o "molde" do acorde (librosa).
Tom: perfis de Krumhansl-Schmuckler. BPM: rastreador de batidas do librosa.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import numpy as np

NOTAS_SUST = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
NOTAS_BEMOL = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"]
_INDICE = {n: i for i, n in enumerate(NOTAS_SUST)} | {n: i for i, n in enumerate(NOTAS_BEMOL)} | {
    "Cb": 11, "Fb": 4, "E#": 5, "B#": 0,
}

# qualidade JAMS -> (intervalos em semitons, sufixo na notação brasileira)
QUALIDADES = {
    "maj": ((0, 4, 7), ""),
    "min": ((0, 3, 7), "m"),
    "7": ((0, 4, 7, 10), "7"),
    "maj7": ((0, 4, 7, 11), "7M"),
    "min7": ((0, 3, 7, 10), "m7"),
    "minmaj7": ((0, 3, 7, 11), "m(7M)"),
    "dim": ((0, 3, 6), "°"),
    "dim7": ((0, 3, 6, 9), "°7"),
    "hdim7": ((0, 3, 6, 10), "m7(b5)"),
    "aug": ((0, 4, 8), "+"),
    "sus4": ((0, 5, 7), "sus4"),
    "sus2": ((0, 2, 7), "sus2"),
    "maj6": ((0, 4, 7, 9), "6"),
    "min6": ((0, 3, 7, 9), "m6"),
    "9": ((0, 4, 7, 10, 2), "7(9)"),
    "maj9": ((0, 4, 7, 11, 2), "7M(9)"),
    "min9": ((0, 3, 7, 10, 2), "m7(9)"),
    "7sus4": ((0, 5, 7, 10), "7sus4"),
    "11": ((0, 4, 7, 10, 5), "7(11)"),
    "13": ((0, 4, 7, 10, 9), "7(13)"),
}
_GRAUS = {"1": 0, "b2": 1, "2": 2, "b3": 3, "3": 4, "4": 5, "#4": 6, "b5": 6, "5": 7,
          "#5": 8, "b6": 8, "6": 9, "bb7": 9, "b7": 10, "7": 11, "b9": 1, "9": 2}


@dataclass
class Acorde:
    nome: str          # notação brasileira, ex.: "Am7", "G/B", "C7M"
    inicio: float
    fim: float
    confianca: float   # 0 a 1
    raiz: int          # 0 = C ... 11 = B
    notas: tuple[int, ...]
    rotulo_original: str
    alternativa: str = ""   # 2ª opção quando as duas análises discordam (o editor pode sugerir)


def _nota(indice: int, bemois: bool) -> str:
    return (NOTAS_BEMOL if bemois else NOTAS_SUST)[indice % 12]


def converter_rotulo(rotulo: str, bemois: bool = False) -> tuple[str, int, tuple[int, ...]] | None:
    """'A:min7' -> ('Am7', 9, (9,0,4,7)); 'C:maj/5' -> ('C/G', ...). None para 'N'/'X'."""
    if rotulo in ("N", "X") or ":" not in rotulo and rotulo not in _INDICE:
        return None
    raiz_txt, _, resto = rotulo.partition(":")
    resto = resto or "maj"
    qualidade, _, baixo = resto.partition("/")
    qualidade = qualidade.split("(")[0] or "maj"
    raiz = _INDICE.get(raiz_txt)
    if raiz is None:
        return None
    intervalos, sufixo = QUALIDADES.get(qualidade, ((0, 4, 7), qualidade))
    nome = _nota(raiz, bemois) + sufixo
    notas = tuple(sorted({(raiz + i) % 12 for i in intervalos}))
    if baixo and baixo in _GRAUS and _GRAUS[baixo] != 0:
        nome += "/" + _nota(raiz + _GRAUS[baixo], bemois)
    return nome, raiz, notas


def _cromagrama(wav: Path, sr: int = 22050, hop: int = 2048):
    import librosa

    y, sr = librosa.load(str(wav), sr=sr, mono=True)
    croma = librosa.feature.chroma_cqt(y=y, sr=sr, hop_length=hop)
    return y, sr, croma, hop


def _confianca(croma_seg: np.ndarray, notas: tuple[int, ...]) -> float:
    """Quão bem o som do trecho bate com o acorde escolhido, comparado com as 24 tríades."""
    v = croma_seg.mean(axis=1)
    if v.sum() <= 1e-9:
        return 0.0
    v = v / np.linalg.norm(v)

    def score(ns):
        t = np.zeros(12)
        t[list(ns)] = 1
        return float(v @ (t / np.linalg.norm(t)))

    escolhido = score(notas)
    rivais = [score({r, (r + 4) % 12, (r + 7) % 12}) for r in range(12)]
    rivais += [score({r, (r + 3) % 12, (r + 7) % 12}) for r in range(12)]
    melhor = max(rivais + [escolhido])
    return max(0.0, min(1.0, escolhido / melhor if melhor > 0 else 0.0)) ** 8


_MAIOR = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
_MENOR = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])
# Tons que normalmente se escrevem com bemóis.
_TONS_BEMOL = {"F", "Bb", "Eb", "Ab", "Db", "Gb", "Dm", "Gm", "Cm", "Fm", "Bbm", "Ebm"}


def estimar_tom(croma: np.ndarray) -> tuple[str, bool]:
    perfil = croma.mean(axis=1)
    melhor, nome = -2.0, "C"
    for r in range(12):
        for modelo, sufixo in ((_MAIOR, ""), (_MENOR, "m")):
            c = float(np.corrcoef(perfil, np.roll(modelo, r))[0, 1])
            if c > melhor:
                bemol = (NOTAS_BEMOL[r] + sufixo) in _TONS_BEMOL
                melhor, nome = c, _nota(r, bemol) + sufixo
    return nome, nome in _TONS_BEMOL


def estimar_bpm(y: np.ndarray, sr: int) -> float:
    import librosa

    tempo, _ = librosa.beat.beat_track(y=y, sr=sr)
    return round(float(np.atleast_1d(tempo)[0]))


def _limpar_trocas_rapidas(acordes: list[Acorde], minimo: float = 0.35, curto: float = 0.7) -> list[Acorde]:
    """Remove o "pisca-pisca" de acordes: trechos curtíssimos somem, e um acorde curto com a mesma
    raiz do vizinho (ex.: F7M entre dois F) é absorvido pelo vizinho."""
    def absorver(lista, i, j):
        alvo = lista[j]
        alvo.inicio, alvo.fim = min(alvo.inicio, lista[i].inicio), max(alvo.fim, lista[i].fim)
        del lista[i]

    lista = list(acordes)
    mudou = True
    while mudou:
        mudou = False
        for i, x in enumerate(lista):
            dur = x.fim - x.inicio
            viz = [j for j in (i - 1, i + 1) if 0 <= j < len(lista)]
            if not viz:
                break
            mesma_raiz = [j for j in viz if lista[j].raiz == x.raiz]
            if dur < minimo:
                j = max(viz, key=lambda k: lista[k].fim - lista[k].inicio)
            elif dur < curto and mesma_raiz:
                j = max(mesma_raiz, key=lambda k: lista[k].fim - lista[k].inicio)
                if lista[j].fim - lista[j].inicio < dur:
                    continue
            else:
                continue
            absorver(lista, i, j)
            mudou = True
            break
    # Junta vizinhos que ficaram iguais.
    final: list[Acorde] = []
    for x in lista:
        if final and final[-1].nome == x.nome:
            final[-1].fim = x.fim
            final[-1].confianca = min(final[-1].confianca, x.confianca)
            continue
        final.append(x)
    return final


def _analisar(wav: Path, bemois: bool, croma, quadros_por_seg: float, dicionario: str) -> list[Acorde]:
    from lv_chordia.chord_recognition import chord_recognition

    brutos = chord_recognition(str(Path(wav).resolve()), chord_dict_name=dicionario)
    acordes: list[Acorde] = []
    for seg in brutos:
        conv = converter_rotulo(seg["chord"], bemois)
        if conv is None:
            continue
        nome, raiz, notas = conv
        a = int(seg["start_time"] * quadros_por_seg)
        b = max(int(seg["end_time"] * quadros_por_seg), a + 1)
        conf = _confianca(croma[:, a:b], notas)
        if acordes and acordes[-1].nome == nome and abs(acordes[-1].fim - seg["start_time"]) < 0.05:
            acordes[-1].fim = seg["end_time"]
            continue
        acordes.append(Acorde(nome, seg["start_time"], seg["end_time"], conf, raiz, notas, seg["chord"]))
    return _limpar_trocas_rapidas(acordes)


def _concordancia(x: Acorde, outra: list[Acorde]) -> tuple[float, str]:
    """Quanto da duração de x a outra análise concorda (1 = mesmo acorde, 0,6 = mesma raiz)."""
    dur = max(x.fim - x.inicio, 1e-6)
    pontos, por_nome = 0.0, {}
    for y in outra:
        sobra = min(x.fim, y.fim) - max(x.inicio, y.inicio)
        if sobra <= 0:
            continue
        por_nome[y.nome] = por_nome.get(y.nome, 0) + sobra
        if y.nome == x.nome:
            pontos += sobra
        elif y.raiz == x.raiz or (y.nome.split("/")[0] == x.nome.split("/")[0]):
            pontos += 0.6 * sobra
    rival = max(por_nome, key=por_nome.get) if por_nome else ""
    return min(pontos / dur, 1.0), (rival if rival != x.nome else "")


def detectar(acompanhamento: Path, mix: Path | None = None, dicionario: str = "submission"):
    """Retorna (lista de Acorde, tom, bpm).

    Os acordes vêm do acompanhamento sem voz (nos testes com "Tu És" acertou ~98% do tempo,
    contra ~85% no áudio original). Uma segunda análise, no áudio original, serve de "segunda
    opinião": onde as duas discordam, o acorde é marcado como duvidoso e a alternativa fica
    guardada para o editor sugerir.
    """
    import librosa

    y, sr, croma, hop = _cromagrama(acompanhamento)
    tom, bemois = estimar_tom(croma)
    bpm = estimar_bpm(*librosa.load(str(mix or acompanhamento), sr=22050, mono=True))
    qps = sr / hop

    acordes = _analisar(acompanhamento, bemois, croma, qps, dicionario)
    if mix and Path(mix) != Path(acompanhamento):
        segunda = _analisar(mix, bemois, croma, qps, dicionario)
        for x in acordes:
            concorda, rival = _concordancia(x, segunda)
            x.confianca = min(x.confianca, 0.5 + 0.5 * concorda)  # discordar sozinho não basta para "duvidoso"
            if concorda < 0.6 and rival:
                x.alternativa = rival

    for x in acordes:
        dur = x.fim - x.inicio
        if dur < 1.0:
            x.confianca *= 0.6 + 0.4 * dur
        x.confianca = round(x.confianca, 2)
    return acordes, tom, bpm
