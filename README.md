<p align="center"><img src="docs/capturas/banner.png" alt="Sūji Editor by Rpjunior" width="720"></p>

<h1 align="center">Sūji</h1>
<p align="center"><b>Cifras automáticas a partir do áudio</b><br>by Rpjunior</p>

O Sūji transforma uma música (arquivo de áudio ou link do YouTube) numa **cifra**:
a letra com os acordes em cima da sílaba certa, mais tom e BPM. Depois você revisa
tudo num editor e exporta em **PDF (folha A4)** ou no formato próprio **.suji**, que
abre no celular e no tablet pelo **Sūji Player**.

Tudo roda **no seu computador**, de graça, sem conta e sem enviar nada para a internet.

> **Aviso de autoria:** Sūji © 2026 Ronaldo Jr (rpjuniordev). A versão oficial e gratuita
> está só em **[github.com/rpjuniordev/suji-editor](https://github.com/rpjuniordev/suji-editor)**.
> Se te cobraram pelo Sūji, você pagou por algo gratuito.

## O que tem aqui

| Pasta | O que é |
|---|---|
| [`motor/suji_motor`](motor/suji_motor) | Motor de transcrição: separa a voz, reconhece os acordes e a letra e monta a cifra. |
| [`motor/suji_editor`](motor/suji_editor) | **Sūji Editor** (Windows e Linux): lista de músicas, editor de cifra com construtor de acordes em cascata, diagramas de violão e teclado, player sincronizado, transpor, capotraste, exportar PDF e .suji. |
| [`motor/instalador`](motor/instalador) | Instalador do Windows (NSIS) e, em `linux/`, instalador e AppImage do Linux. |
| [`player`](player) | **Sūji Player**: app para celular e tablet (PWA) que lê arquivos .suji, com rolagem automática e áudio. No ar em <https://rpjuniordev.github.io/suji-player/>. |
| [`identidade`](identidade) | Logo e tela de abertura. |

## Como usar o Sūji Editor

<p align="center"><img src="docs/capturas/tela-inicial.png" alt="Tela inicial do Sūji Editor" width="820"></p>

À esquerda ficam **Minhas músicas** (com busca e lixeira em cada uma), o botão **Nova música**
e o **Abrir .suji**. Embaixo, **Abrir pasta das cifras** e a engrenagem ⚙, onde você escolhe
em que pasta as cifras ficam guardadas. À direita fica o painel de áudio e o desenho do acorde.

### 1. Gerar uma cifra nova

<p align="center"><img src="docs/capturas/nova-musica.png" alt="Janela Nova música" width="420"></p>

1. Clique em **+ Nova música**.
2. Cole um **link do YouTube** *ou* escolha um **arquivo de áudio** (mp3, wav, m4a…).
3. Em **Opções** dá para trocar o idioma da letra e a precisão (Alta = mais precisa, porém mais lenta).
4. Clique em **Gerar cifra**. Uma barra mostra o andamento em % e as etapas
   (separar a voz, acordes, letra, montar a cifra). Leva de 10 a 15 minutos num PC comum,
   e você pode continuar editando outras cifras enquanto isso. Dá para cancelar a qualquer momento.
5. Confira a ficha da música (clique na faixa com o título para abrir): título, artista, tom, BPM e notas.
   Os campos preenchidos automaticamente aparecem marcados como *auto*.

### 2. Revisar e editar

<p align="center"><img src="docs/capturas/editor-cifra.png" alt="Editor de cifra" width="760"></p>

- **Clique num acorde** para trocar: abre o construtor em cascata
  (nota → tipo → extensões → baixo), com prévia e botão de ouvir.
- **Arraste o acorde** para outra sílaba para acertar o encaixe.
- **Clique no espaço acima da letra** para colocar um acorde novo.
- Acordes em que o Sūji ficou em dúvida aparecem **sublinhados**, com a outra opção ao lado
  (ex.: `G ou C`). Desmarque **Mostrar dúvidas** para esconder.
- Ao passar o mouse numa linha aparecem botões para **tocar a partir dali** ▶, **editar a letra** ✎
  (ou dois cliques na letra), **inserir uma linha abaixo** ⊕ e **apagar a linha** ✕;
  **+ seção** marca Intro, Refrão, Solo…
- Na barra de cima: **Tom** (−½ / +½) para transpor, **Capo** (capotraste), **Todos em ♯ / ♭** (troca todos os
  acordes de sustenido para bemol, ou o contrário, de uma vez) e **Simplificar**
  (deixa os acordes mais fáceis).
- Clique em **Salvar** (ou `Ctrl+S`). O ↶ (ou `Ctrl+Z`) desfaz a última mudança.

### 3. Ouvir junto com a cifra

<p align="center">
  <img src="docs/capturas/painel-audio.png" alt="Painel de áudio" width="300">
  &nbsp;&nbsp;
  <img src="docs/capturas/diagrama-acorde.png" alt="Diagrama do acorde Am7 no violão e no teclado" width="300">
</p>

- O ▶ toca a música e a linha que está sendo cantada fica destacada; com **Rolar a cifra junto**,
  a tela acompanha sozinha.
- **Repetir linha** fica tocando o mesmo trecho em loop, e a **Velocidade** deixa mais devagar
  (ótimo para tirar um trecho difícil).
- Em **Acorde** aparece o desenho no **violão** e no **teclado**: do acorde que está tocando,
  ou do acorde em que você passar o mouse.

### 4. Exportar e levar para o celular

- No botão **Exportar ▾** (ou com o botão direito numa música da lista):
  - **PDF (folha A4)**: pronto para imprimir, em fundo branco.
  - **Arquivo .suji (cifra + áudio)**: o formato do Sūji. Dois cliques num `.suji` abrem no editor,
    e ele também abre no **Sūji Player**.
- **No celular ou tablet:** instale o Sūji Player em <https://rpjuniordev.github.io/suji-player/>,
  mande o `.suji` para o aparelho (WhatsApp, Drive, cabo…) e toque em **Abrir .suji**.
  No Player, a cifra rola sozinha ou acompanha o áudio, dá para mudar o tom, e a pinça com
  dois dedos aumenta ou diminui a letra. A barra de controles se recolhe sozinha; um toque
  na cifra traz de volta.

### Excluir uma música

Clique na lixeira 🗑 da música. Por padrão ela só **sai da lista** (os arquivos continuam na pasta).
Se marcar **Excluir também todos os arquivos desta música**, a cifra, o PDF e o áudio vão para
a Lixeira do sistema.

## Sūji Player no celular e no tablet

<p align="center">
  <img src="docs/capturas/player-lista.jpg" alt="Sūji Player: lista de músicas" width="260">
  &nbsp;&nbsp;
  <img src="docs/capturas/player-retrato.jpg" alt="Sūji Player: cifra com a barra de controles" width="260">
</p>
<p align="center"><img src="docs/capturas/player-paisagem.jpg" alt="Sūji Player deitado" width="640"></p>

1. No Chrome do celular, abra <https://rpjuniordev.github.io/suji-player/> e toque em
   **⋮ → Instalar app** (ou *Adicionar à tela inicial*). Ele passa a abrir como um app e funciona sem internet.
2. No Sūji Editor, exporte a música em **Exportar ▾ → Arquivo .suji** e mande o arquivo para o
   celular (WhatsApp, Drive, cabo…).
3. No Player, toque em **📂 Abrir .suji**, ou, com o app instalado, use **Compartilhar → Sūji Player** direto do WhatsApp.
   A música fica guardada na lista; a lixeira 🗑 tira da lista.
4. Toque na música para ler. Na barra de baixo:
   - **▶** toca o áudio, e a cifra acompanha a música sozinha (sem áudio, ela rola na velocidade escolhida);
   - **ÁUDIO − / +** deixa a música mais lenta (50% a 100%) — ou a rolagem, quando não há áudio;
   - **TOM − / +** transpõe meio tom por vez;
   - **LETRA A− / A+** muda o tamanho da letra. A **pinça com dois dedos** faz o mesmo.
5. A barra se recolhe sozinha depois de alguns segundos para não cobrir a cifra; **um toque na cifra**
   traz de volta. Tocar num acorde mostra o desenho dele no violão e no teclado.
6. Em pé, a barra ocupa toda a largura com botões grandes; deitado, fica no meio da tela.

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

## Apoie o Sūji

O Sūji é gratuito e sempre vai ser. Se ele te ajudou, você pode apoiar o desenvolvimento
com qualquer valor pelo Pix, no botão **Apoie o Sūji** do editor (abaixo do teclado do
acorde) ou na tela **Sobre** (ícone ⓘ no canto de baixo). É voluntário e não libera
nenhuma função extra: é só um obrigado.

## Licença

Copyright © 2026 Rpjunior (Ronaldo Jr.)

O Sūji é software livre, sob a **[GNU GPL v3.0](LICENSE)**. Em palavras simples:
você pode usar, estudar, modificar e até vender cópias, desde que quem distribuir
o Sūji (modificado ou não) entregue também o código-fonte, sob a mesma licença,
mantendo os créditos. Não há garantia de funcionamento.

Componentes de terceiros e as licenças de cada um: [LICENCAS-TERCEIROS.txt](LICENCAS-TERCEIROS.txt).
