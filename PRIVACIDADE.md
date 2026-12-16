# Aviso de privacidade (LGPD)

Este aviso vale para o **Sūji Editor** (Windows e Linux) e para o **Sūji Player** (celular e tablet).

## Resumo

O Sūji **não coleta dados pessoais**. Não tem cadastro, login, propaganda, estatística de uso
nem servidor próprio. Tudo o que você faz fica no seu aparelho.

## O que fica guardado, e onde

| O quê | Onde |
|---|---|
| Cifras (`.json`, `.txt`, `.pdf`) | Na pasta que você escolheu (padrão: `Documentos/Suji/Cifras`). |
| Áudio das músicas | Em `~/.suji/audios` (no Windows, `C:\Users\<você>\.suji\audios`). |
| Configurações (pasta das cifras) | Em `~/.suji/config.json` e, no Windows, no registro do usuário (`HKCU\Software\Suji`). |
| Biblioteca do Sūji Player | No armazenamento do navegador do próprio celular (IndexedDB). Não sai do aparelho. |

Você pode apagar tudo a qualquer momento: pelo próprio app (lixeira de cada música),
desinstalando, ou apagando essas pastas. No Player, *Excluir da lista* ou limpar os dados do site.

## Quando o Sūji usa a internet

- **Primeiro uso do motor:** baixa os modelos de IA (Hugging Face e Meta). Só baixa; não envia nada seu.
- **Link do YouTube:** quando você cola um link, o Sūji baixa o áudio desse vídeo direto do YouTube,
  como um navegador faria. O YouTube vê esse acesso, como em qualquer visita ao site.
- **Instalação:** o instalador baixa os componentes do Python (PyPI e PyTorch).
- **Sūji Player:** o app é carregado do GitHub Pages. Os arquivos `.suji` que você abre **não** são enviados para lá.

## Seus direitos

Como o Sūji não tem nenhum dado seu, não há o que pedir, corrigir ou excluir do nosso lado:
o controle é todo seu, no seu aparelho. Dúvidas: abra uma *issue* neste repositório.
