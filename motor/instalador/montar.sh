#!/usr/bin/env bash
# Monta o instalador do Windows (Suji-Instalador-<versão>.exe) com o NSIS (makensis).
set -euo pipefail
cd "$(dirname "$0")"
# uv.exe (instalador do Python embutido) não fica no repositório: baixa do PyPI na primeira vez.
if [ ! -f uv.exe ]; then
  echo "Baixando uv.exe do PyPI…"
  URL=$(python3 -c "import json,urllib.request as u;d=json.load(u.urlopen('https://pypi.org/pypi/uv/json'));print(next(f['url'] for f in d['urls'] if f['filename'].endswith('win_amd64.whl')))")
  TMP=$(mktemp -d); curl -fsSL "$URL" -o "$TMP/uv.whl"
  python3 -c "import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);n=next(x for x in z.namelist() if x.endswith('/uv.exe'));open('uv.exe','wb').write(z.read(n))" "$TMP/uv.whl"
  rm -rf "$TMP"
fi
VERSAO=$(grep -m1 '^version' ../pyproject.toml | cut -d'"' -f2)
rm -rf pacote; mkdir -p pacote/app
cp ../pyproject.toml ../LEIAME.md pacote/app/
cp -r ../suji_motor ../suji_editor pacote/app/
find pacote -name __pycache__ -prune -exec rm -rf {} +
cp uv.exe uv-LICENSE-MIT.txt ../suji_editor/static/suji.ico pacote/
printf '\xef\xbb\xbf' > pacote/LICENCAS.txt && cat LICENCAS.txt >> pacote/LICENCAS.txt
makensis -V2 -DVERSAO="$VERSAO" suji.nsi
rm -rf pacote
echo "Pronto: $(pwd)/Suji-Instalador-$VERSAO.exe"
