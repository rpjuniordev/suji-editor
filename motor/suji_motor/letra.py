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


# Frases que o Whisper costuma inventar em trechos sem fala (vêm de legendas de vídeos).
_ALUCINACOES = ("amara.org", "legenda", "inscreva-se", "obrigado por assistir", "tchau, tchau", "tchau tchau",
                "nope", "acesse", "www.", ".com")


def _trechos_com_voz(audio, sr: int, maximo: float = 28.0) -> list[tuple[int, int]]:
    """Trechos com voz na faixa de voz separada (amostras), cada um com no máximo `maximo` segundos.

    Junta duas detecções: o Silero VAD (treinado com fala) e a energia da própria faixa de voz.
    Só o Silero não basta: em refrões cantados, com coro, notas longas e eco, ele às vezes não
    reconhece canto como voz e a letra inteira de um trecho some. Como o Demucs já tirou os
    instrumentos, energia alta nessa faixa é voz. Trechos longos são cortados no ponto mais
    silencioso (respiração entre frases), nunca no meio de uma palavra.
    """
    import numpy as np
    from faster_whisper.vad import VadOptions, get_speech_timestamps

    q = int(0.05 * sr)                      # quadros de 50 ms
    n = len(audio) // q
    if n == 0:
        return []
    db = 20 * np.log10(np.sqrt(np.mean(audio[: n * q].reshape(n, q) ** 2, axis=1)) + 1e-9)
    ativo = np.zeros(n, dtype=bool)
    sinal = db[db > -80]
    if sinal.size:
        ref = float(np.percentile(sinal, 95))
        ativo |= db > max(-45.0, ref - 30.0)
    for t in get_speech_timestamps(audio, VadOptions(threshold=0.35, min_silence_duration_ms=3000, speech_pad_ms=300,
                                                     max_speech_duration_s=float("inf"))):
        ativo[t["start"] // q: t["end"] // q + 1] = True

    # Intervalos: junta pausas menores que 3 s, descarta estalos (< 0,4 s), folga de 0,3 s.
    trechos: list[list[int]] = []
    i = 0
    while i < n:
        if not ativo[i]:
            i += 1
            continue
        j = i
        while j < n and ativo[j]:
            j += 1
        if trechos and i - trechos[-1][1] < 60:
            trechos[-1][1] = j
        else:
            trechos.append([i, j])
        i = j
    trechos = [[max(0, a - 6), min(n, b + 6)] for a, b in trechos if b - a >= 8]

    # Corta trechos longos no quadro mais baixo (suavizado em 300 ms) entre 10 s e `maximo`.
    suave = np.convolve(db, np.ones(6) / 6, mode="same")
    lim, minimo = int(maximo / 0.05), int(10 / 0.05)
    final: list[tuple[int, int]] = []
    for a, b in trechos:
        while b - a > lim:
            corte = a + minimo + int(np.argmin(suave[a + minimo: a + lim]))
            final.append((a, corte))
            a = corte
        final.append((a, b))
    return [(a * q, min(len(audio), b * q)) for a, b in final]


def transcrever(voz: Path, idioma: str | None = "pt", modelo: str = "large-v3", dispositivo: str = "auto",
                ao_avancar=None) -> list[Linha]:
    from faster_whisper import WhisperModel

    from faster_whisper.audio import decode_audio

    tipo = "int8" if dispositivo in ("cpu", "auto") else "float16"
    whisper = WhisperModel(modelo, device=dispositivo, compute_type=tipo)

    # 1) Acha os trechos em que há voz na voz separada (Silero VAD + energia).
    # 2) Transcreve cada trecho separadamente: assim o Whisper não "pula" um verso achando que
    #    é silêncio, e uma frase nunca atravessa um solo instrumental.
    sr = 16000
    audio = decode_audio(str(voz), sampling_rate=sr)
    blocos = [{"start": a, "end": b} for a, b in _trechos_com_voz(audio, sr)]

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
                beam_size=5,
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
        texto_seg = " ".join(w.word.strip() for w in ws).lower()
        if (prob_media < 0.45 or (seg.no_speech_prob > 0.8 and seg.avg_logprob < -0.7)
                or any(a in texto_seg for a in _ALUCINACOES)):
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
