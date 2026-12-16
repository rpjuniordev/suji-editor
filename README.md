<p align="center"><img src="identidade/suji-logo-ambar.svg" width="140" alt="Logo do Sūji"></p>

<h1 align="center">Sūji</h1>
<p align="center"><b>Cifras automáticas a partir do áudio</b><br>by Rpjunior</p>

O Sūji transforma uma música (arquivo de áudio ou link do YouTube) numa **cifra**:
a letra com os acordes em cima da sílaba certa, mais tom e BPM. Depois você revisa
tudo num editor e exporta em **PDF (folha A4)** ou no formato próprio **.suji**, que
abre no celular e no tablet pelo **Sūji Player**.

Tudo roda **no seu computador**, de graça, sem conta e sem enviar nada para a internet.

## O que tem aqui

| Pasta | O que é |
|---|---|
| [`motor/suji_motor`](motor/suji_motor) | Motor de transcrição: separa a voz, reconhece os acordes e a letra e monta a cifra. |
| [`motor/suji_editor`](motor/suji_editor) | **Sūji Editor** (Windows e Linux): lista de músicas, editor de cifra com construtor de acordes em cascata, diagramas de violão e teclado, player sincronizado, transpor, capotraste, exportar PDF e .suji. |
| [`motor/instalador`](motor/instalador) | Instalador do Windows (NSIS) e, em `linux/`, instalador e AppImage do Linux. |
| [`player`](player) | **Sūji Player**: app para celular e tablet (PWA) que lê arquivos .suji, com rolagem automática e áudio. No ar em <https://rpjuniordev.github.io/suji-player/>. |
| [`identidade`](identidade) | Logo e tela de abertura. |

## Como funciona o motor

1. **Demucs** separa a voz dos instrumentos.
2. **lv-chordia** reconhece os acordes no acompanhamento (sem a voz, fica bem mais preciso).
3. **faster-whisper** transcreve a letra, com o tempo de cada palavra.
4. **librosa** calcula o tom e o BPM; **Pyphen** separa as sílabas para encaixar cada acorde.
5. Sai um `.json` com os tempos e a certeza de cada acorde, que o editor abre.

Os acordes saem em notação brasileira (`7M`, `m7(b5)`, `°`…).

## Instalar

- **Windows:** baixe o instalador na página de *Releases* e dê dois cliques. Não precisa ser administrador.
- **Linux:** baixe o `suji-linux-<versão>.zip`, descompacte e rode `./instalar.sh`. Ou use o AppImage.
- **Celular/tablet:** abra <https://rpjuniordev.github.io/suji-player/> no Chrome e toque em *Instalar app*.

Na primeira vez que transcrever uma música, o Sūji baixa os modelos de IA (cerca de 1 GB).

## Para quem quer mexer no código

Precisa de [uv](https://docs.astral.sh/uv/) e Python 3.11.

```bash
cd motor
uv venv --python 3.11 && uv pip install -e .
uv run python -m suji_motor "musica.mp3"        # só o motor
uv run python -m suji_editor                    # abre o editor
```

Montar os instaladores: `bash motor/instalador/montar.sh` (Windows, precisa do `makensis`)
e `bash motor/instalador/linux/montar.sh` (Linux).

## Privacidade (LGPD)

O Sūji não coleta, não envia e não guarda dados pessoais em servidor nenhum.
Veja [PRIVACIDADE.md](PRIVACIDADE.md).

## Avisos

- **YouTube:** os Termos de Uso do YouTube não permitem baixar conteúdo sem autorização.
  Use links só para músicas que você tem direito de usar (suas, liberadas pelo autor ou
  para estudo pessoal). Arquivos de áudio que você já tem não têm essa restrição.
- **Direitos das músicas:** a cifra que o Sūji gera é sua, mas a música (letra, melodia e
  gravação) continua sendo de quem a criou. Ao compartilhar um `.suji`, que leva o áudio
  junto, respeite isso.
- **Precisão:** a transcrição é automática e pode errar. Revise no editor antes de usar.

## Licença

Copyright © 2026 Rpjunior (Ronaldo Jr.)

O Sūji é software livre, sob a **[GNU GPL v3.0](LICENSE)**. Em palavras simples:
você pode usar, estudar, modificar e até vender cópias, desde que quem distribuir
o Sūji (modificado ou não) entregue também o código-fonte, sob a mesma licença,
mantendo os créditos. Não há garantia de funcionamento.

Componentes de terceiros e as licenças de cada um: [LICENCAS-TERCEIROS.txt](LICENCAS-TERCEIROS.txt).
