# Sūji: motor de transcrição (passo 1)

Transforma um áudio (mp3, wav, m4a…) ou um link do YouTube numa cifra:
letra com os acordes em cima da sílaba certa, mais tom e BPM.

## Instalar no Windows (uma vez só)
1. Copie esta pasta `motor` para o seu PC (ex.: `Documentos\Suji\motor`).
2. Dê dois cliques em **instalar.bat**. Ele baixa o Python e as ferramentas
   (uns 2 a 3 GB, pode levar de 5 a 20 minutos). Não precisa ser administrador.

## Usar
- Arraste um arquivo de áudio **em cima do suji.bat**, ou
- dê dois cliques no **suji.bat** e cole um link do YouTube.

A cifra sai em `Documentos\Suji\Cifras` (a mesma pasta Documentos que você usa, inclusive se ela estiver no OneDrive), em dois arquivos:
- `.txt`: a cifra pronta para ler;
- `.json`: a cifra com os tempos e o grau de certeza de cada acorde (o editor do passo 2 vai usar).

Na primeira vez ele baixa os modelos de IA (mais ~1 GB), então demora mais.

## Opções (para usar no Prompt de Comando)
- `--modelo medium` ou `--modelo large-v3`: letra mais precisa, porém mais lenta (padrão: `large-v3`, o mais preciso; `turbo` é mais rápido).
- `--idioma en` (ou `auto`): para músicas em outro idioma (padrão: `pt`).
- `--sem-separacao`: pula a separação da voz (bem mais rápido, menos preciso).
- `--dispositivo cuda`: usa placa de vídeo NVIDIA, se tiver.

Exemplo: `suji.bat "C:\Musicas\minha.mp3" --modelo medium`

## Ferramentas usadas (todas gratuitas, rodam no seu PC)
| Função | Ferramenta | Licença |
|---|---|---|
| Acordes | lv-chordia (ISMIR 2019) | MIT |
| Letra | faster-whisper / Whisper | MIT |
| Separar voz | Demucs | MIT |
| Sílabas | Pyphen | LGPL/MPL |
| Áudio, tom, BPM | librosa, ffmpeg | ISC / LGPL |
| Links | yt-dlp | Unlicense |

Obs.: baixar áudio do YouTube vai contra os termos de uso do YouTube; para uso
pessoal é comum, mas isso precisa ser revisto antes de vender o app (passo 3).

## Editor (passo 2)
Dê dois cliques em **editor.bat** (Linux: `./editor.sh`). Abre a janela do Sūji Editor com:
- a lista das suas cifras (Documentos\Suji\Cifras) e o botão **Nova música** (link ou arquivo);
- a ficha da música (nome, artista, tom, BPM, notas de rodapé; o selo "auto" some quando você edita);
- a cifra: clique num acorde para abrir o construtor em cascata (nota → tipo → extensões → baixo,
  com violão, teclado e botão de ouvir); arraste o acorde para outra sílaba; clique no espaço
  acima da letra para adicionar; dois cliques na letra para corrigir;
- player com forma de onda, linha atual destacada e "Repetir linha" em velocidade reduzida;
- transpor, capotraste e simplificar;
- "Todos em ♯ / ♭": troca todos os acordes de sustenido para bemol (ou o contrário) de uma vez;
- **Exportar** (ao lado do título): gera o PDF em folha A4 do jeito que está na tela e abre o
  "Salvar como" com o nome da música;
- **lixeira** em cada música da lista (ou botão direito → Excluir da lista…). Sem marcar a caixa,
  a música só sai da lista (o arquivo vira ".json.removido"; tire o ".removido" para ela voltar).
  Marcando "Excluir também todos os arquivos", cifra, PDF e áudio vão para a Lixeira.
Atalhos: Ctrl+S salvar, Ctrl+Z desfazer, Espaço tocar/pausar.
