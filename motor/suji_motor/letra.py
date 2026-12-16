"""Transcrição da letra com faster-whisper (MIT), com o tempo de cada palavra."""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path


@dataclass
class Palavra:
    texto: str
    inicio: float
    fim: float
    prob: float = 1.0


@dataclass
class Linha:
    palavras: list[Palavra]

    @property
    def inicio(self) -> float:
        return self.palavras[0].inicio

    @property
    def fim(self) -> float:
        return self.palavras[-1].fim

    @property
    def texto(self) -> str:
        return " ".join(p.texto for p in self.palavras)


def transcrever(voz: Path, idioma: str | None = "pt", modelo: str = "small", dispositivo: str = "auto",
                ao_avancar=None) -> list[Linha]:
    from faster_whisper import WhisperModel

    from faster_whisper.audio import decode_audio
    from faster_whisper.vad import VadOptions, get_speech_timestamps

    tipo = "int8" if dispositivo in ("cpu", "auto") else "float16"
    whisper = WhisperModel(modelo, device=dispositivo, compute_type=tipo)

    # 1) Acha os trechos em que há voz (Silero VAD) na voz separada.
    # 2) Transcreve cada trecho separadamente: assim o Whisper não "pula" um verso achando que
    #    é silêncio, e uma frase nunca atravessa um solo instrumental.
    sr = 16000
    audio = decode_audio(str(voz), sampling_rate=sr)
    blocos = get_speech_timestamps(
        audio, VadOptions(min_silence_duration_ms=3000, speech_pad_ms=300, max_speech_duration_s=28)
    )

    duracao = len(audio) / sr

    def segmentos_do_bloco():
        for bl in blocos:
            inicio = bl["start"] / sr
            segs, _ = whisper.transcribe(
                audio[bl["start"]:bl["end"]],
                language=idioma,
                word_timestamps=True,
                vad_filter=False,
                no_speech_threshold=None,       # o VAD já garantiu que há voz aqui
                condition_on_previous_text=False,
            )
            for seg in segs:
                for w in seg.words or []:
                    w.start += inicio
                    w.end += inicio
                if ao_avancar and duracao > 0:
                    ao_avancar(min(1.0, (inicio + seg.end) / duracao))
                yield seg

    segmentos = segmentos_do_bloco()
    palavras: list[Palavra] = []
    descartados.clear()
    fronteiras: set[int] = set()  # índices de palavras que começam um novo segmento do Whisper
    for seg in segmentos:
        ws = [w for w in (seg.words or []) if w.word.strip()]
        if not ws:
            continue
        # Filtra "alucinações" do Whisper (texto inventado em trechos só instrumentais).
        prob_media = sum(w.probability for w in ws) / len(ws)
        if prob_media < 0.45 or (seg.no_speech_prob > 0.8 and seg.avg_logprob < -0.7):
            # Guardado como "possível letra": o editor mostra e o usuário decide.
            descartados.append({"texto": " ".join(w.word.strip() for w in ws), "inicio": ws[0].start,
                                "fim": ws[-1].end, "prob": round(prob_media, 2)})
            continue
        fronteiras.add(len(palavras))
        for w in ws:
            texto = w.word.strip()
            if not texto:
                continue
            # "chama -me" -> "chama-me": pronome com hífen gruda na palavra anterior.
            if palavras and (texto.startswith("-") or texto in {",", ".", "!", "?", "…"}):
                anterior = palavras[-1]
                palavras[-1] = Palavra(anterior.texto + texto, anterior.inicio, w.end, min(anterior.prob, w.probability))
                continue
            palavras.append(Palavra(texto, w.start, w.end, w.probability))
    return quebrar_linhas(palavras, fronteiras)


# Trechos que pareciam letra mas foram descartados na última transcrição.
descartados: list[dict] = []

MAX_CHARS = 45
PAUSA_FORTE = 0.8


def _tamanho(ps: list[Palavra]) -> int:
    return len(" ".join(p.texto for p in ps))


def quebrar_linhas(palavras: list[Palavra], fronteiras: set[int] | None = None) -> list[Linha]:
    """Divide a letra em linhas de cifra.

    1. Quebra onde a voz faz pausa (>= 0,8 s).
    2. Linha longa demais é dividida no melhor ponto: maior pausa, de preferência fim de frase
       do Whisper ou pontuação, e perto do meio.
    3. Linhas órfãs (1 ou 2 palavras) se juntam à vizinha mais próxima no tempo.
    """
    fronteiras = fronteiras or set()
    if not palavras:
        return []
    blocos: list[list[tuple[int, Palavra]]] = [[(0, palavras[0])]]
    for i in range(1, len(palavras)):
        if palavras[i].inicio - palavras[i - 1].fim >= PAUSA_FORTE:
            blocos.append([])
        blocos[-1].append((i, palavras[i]))

    def dividir(bloco):
        ps = [p for _, p in bloco]
        if _tamanho(ps) <= MAX_CHARS or len(bloco) < 2:
            return [bloco]
        melhor, corte = -1e9, 1
        for k in range(1, len(bloco)):
            esq, dir_ = ps[:k], ps[k:]
            pausa = ps[k].inicio - ps[k - 1].fim
            nota = pausa * 4
            nota += 1.0 if bloco[k][0] in fronteiras else 0
            nota += 1.0 if ps[k - 1].texto[-1:] in ",.;!?…" else 0
            nota -= abs(_tamanho(esq) - _tamanho(dir_)) / MAX_CHARS  # prefere o meio
            nota -= 3 if min(len(esq), len(dir_)) < 3 else 0           # evita sobrar 1-2 palavras
            if nota > melhor:
                melhor, corte = nota, k
        return dividir(bloco[:corte]) + dividir(bloco[corte:])

    linhas = [[p for _, p in b] for bloco in blocos for b in dividir(bloco)]

    # Junta linhas órfãs com a vizinha mais próxima, se couber.
    mudou = True
    while mudou:
        mudou = False
        for i, ln in enumerate(linhas):
            if len(ln) > 2 or len(linhas) == 1:
                continue
            opcoes = []
            if i > 0:
                opcoes.append((ln[0].inicio - linhas[i - 1][-1].fim, i - 1))
            if i + 1 < len(linhas):
                opcoes.append((linhas[i + 1][0].inicio - ln[-1].fim, i + 1))
            for gap, j in sorted(opcoes):
                juntas = linhas[j] + ln if j < i else ln + linhas[j]
                if gap < 2.0 and _tamanho(juntas) <= MAX_CHARS + 15:
                    linhas[min(i, j)] = juntas
                    del linhas[max(i, j)]
                    mudou = True
                    break
            if mudou:
                break
    return [Linha(ln) for ln in linhas]
