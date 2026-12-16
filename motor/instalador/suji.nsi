; Instalador do Sūji Editor para Windows (NSIS 3, Unicode).
; Gera: Suji-Instalador-<versão>.exe   (compilar com: ./montar.sh)
;
; O que faz:
;   - copia o programa para %LOCALAPPDATA%\Programs\Suji (não pede administrador);
;   - cria o ambiente Python com o uv (baixa os componentes na primeira vez, ~2 GB);
;   - atalhos na Área de Trabalho e no Menu Iniciar, com o ícone do Sūji;
;   - associa os arquivos .suji ao Sūji (duplo clique abre no editor), com o mesmo ícone;
;   - registra o desinstalador em "Aplicativos instalados".
; As cifras (Documentos\Suji\Cifras) e os áudios (%USERPROFILE%\.suji) nunca são apagados.

Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"

!ifndef VERSAO
  !define VERSAO "0.0.0"
!endif
!define APP "Sūji Editor"
!define CHAVE_DESINST "Software\Microsoft\Windows\CurrentVersion\Uninstall\Suji"
!define PY "$INSTDIR\.venv\Scripts\python.exe"
!define PYW "$INSTDIR\.venv\Scripts\pythonw.exe"

Name "${APP}"
Var PastaCifras
OutFile "Suji-Instalador-${VERSAO}.exe"
InstallDir "$LOCALAPPDATA\Programs\Suji"
InstallDirRegKey HKCU "${CHAVE_DESINST}" "InstallLocation"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ShowInstDetails show
ShowUninstDetails show
BrandingText "Sūji ${VERSAO} · by Rpjunior"

VIProductVersion "${VERSAO}.0"
VIAddVersionKey /LANG=1046 "ProductName" "${APP}"
VIAddVersionKey /LANG=1046 "CompanyName" "Rpjunior"
VIAddVersionKey /LANG=1046 "FileDescription" "Instalador do ${APP}"
VIAddVersionKey /LANG=1046 "FileVersion" "${VERSAO}"
VIAddVersionKey /LANG=1046 "ProductVersion" "${VERSAO}"
VIAddVersionKey /LANG=1046 "LegalCopyright" "Rpjunior"

!define MUI_ICON "pacote\suji.ico"
!define MUI_UNICON "pacote\suji.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Instalar o ${APP} ${VERSAO}"
!define MUI_WELCOMEPAGE_TEXT "O Sūji transforma um áudio ou link do YouTube em cifra (letra + acordes), que você edita e exporta em PDF.$\r$\n$\r$\nNa primeira instalação, o instalador baixa da internet os componentes de inteligência artificial (cerca de 2 GB). Isso pode levar de 5 a 20 minutos. Atualizações depois são bem mais rápidas.$\r$\n$\r$\nSe o Sūji Editor estiver aberto, feche-o antes de continuar."
!define MUI_LICENSEPAGE_TEXT_TOP "Componentes usados pelo Sūji e suas licenças:"
!define MUI_LICENSEPAGE_TEXT_BOTTOM "Clique em Próximo para continuar."
!define MUI_LICENSEPAGE_BUTTON "Próximo >"
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Abrir o Sūji Editor agora"
!define MUI_FINISHPAGE_RUN_FUNCTION AbrirSuji

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE "pacote\LICENCAS.txt"
!insertmacro MUI_PAGE_DIRECTORY
; Segunda escolha de pasta: onde ficam as cifras (pode trocar depois em ⚙ Configurações)
!define MUI_PAGE_HEADER_TEXT "Pasta das cifras"
!define MUI_PAGE_HEADER_SUBTEXT "Escolha onde o Sūji vai guardar as suas cifras."
!define MUI_DIRECTORYPAGE_TEXT_TOP "As cifras que você gerar e editar ficam nesta pasta. Pode ser qualquer lugar, inclusive no OneDrive ou num pendrive. Se você já tem cifras na pasta anterior, elas são levadas para a nova.$\r$\n$\r$\nDá para trocar depois no Sūji Editor, no botão ⚙ (Configurações)."
!define MUI_DIRECTORYPAGE_TEXT_DESTINATION "Pasta das cifras"
!define MUI_DIRECTORYPAGE_VARIABLE $PastaCifras
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"

Function AbrirSuji
  SetOutPath "$INSTDIR"
  Exec '"${PYW}" -m suji_editor'
FunctionEnd

Function .onInit
  ReadRegStr $PastaCifras HKCU "Software\Suji" "PastaCifras"
  ${If} $PastaCifras == ""
    StrCpy $PastaCifras "$DOCUMENTS\Suji\Cifras"
  ${EndIf}
  ; Sūji aberto? (o editor grava a porta em %USERPROFILE%\.suji\editor.porta enquanto está aberto)
  ${If} ${FileExists} "$PROFILE\.suji\editor.porta"
    MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "O Sūji Editor parece estar aberto.$\r$\nSalve o que estiver fazendo, feche a janela dele e clique em OK." /SD IDOK IDOK seguir
    Abort
    seguir:
  ${EndIf}
FunctionEnd

Section "Sūji Editor" SecPrincipal
  SectionIn RO
  SetOutPath "$INSTDIR"
  File "pacote\uv.exe"
  File "pacote\uv-LICENSE-MIT.txt"
  File "pacote\suji.ico"
  File "pacote\LICENCAS.txt"
  ; código antigo sai antes (o ambiente .venv fica, para a atualização ser rápida)
  RMDir /r "$INSTDIR\app"
  SetOutPath "$INSTDIR\app"
  File /r "pacote\app\*.*"

  DetailPrint "Preparando o Python 3.11..."
  nsExec::ExecToLog '"$INSTDIR\uv.exe" venv --python 3.11 --allow-existing "$INSTDIR\.venv"'
  Pop $0
  ${If} $0 != 0
    MessageBox MB_ICONSTOP "Não consegui preparar o Python (código $0).$\r$\nConfira a internet e rode o instalador de novo." /SD IDOK
    Abort
  ${EndIf}

  DetailPrint "Baixando e instalando os componentes (na primeira vez leva alguns minutos)..."
  nsExec::ExecToLog '"$INSTDIR\uv.exe" pip install --python "${PY}" --reinstall-package suji-motor "$INSTDIR\app"'
  Pop $0
  ${If} $0 != 0
    MessageBox MB_ICONSTOP "Não consegui instalar os componentes (código $0).$\r$\nConfira a internet e rode o instalador de novo." /SD IDOK
    Abort
  ${EndIf}

  DetailPrint "Conferindo a instalação..."
  nsExec::ExecToLog '"${PY}" -c "import suji_editor, suji_motor, webview, send2trash"'
  Pop $0
  ${If} $0 != 0
    MessageBox MB_ICONSTOP "A instalação não ficou completa (código $0). Rode o instalador de novo." /SD IDOK
    Abort
  ${EndIf}

  DetailPrint "Pasta das cifras: $PastaCifras"
  nsExec::ExecToLog '"${PY}" -m suji_editor.pastas --definir "$PastaCifras" --mover'
  Pop $0
  ${If} $0 != 0
    MessageBox MB_ICONEXCLAMATION "Não consegui usar a pasta $PastaCifras para as cifras.$\r$\nO Sūji vai usar a pasta anterior; dá para trocar depois em ⚙ Configurações." /SD IDOK
  ${EndIf}
  WriteRegStr HKCU "Software\Suji" "PastaCifras" "$PastaCifras"

  ; Atalhos (o "Iniciar em" é a pasta do programa)
  SetOutPath "$INSTDIR"
  CreateShortCut "$DESKTOP\Sūji Editor.lnk" "${PYW}" "-m suji_editor" "$INSTDIR\suji.ico" 0 SW_SHOWNORMAL "" "Abrir o Sūji Editor"
  CreateDirectory "$SMPROGRAMS\Sūji"
  CreateShortCut "$SMPROGRAMS\Sūji\Sūji Editor.lnk" "${PYW}" "-m suji_editor" "$INSTDIR\suji.ico" 0 SW_SHOWNORMAL "" "Abrir o Sūji Editor"
  CreateShortCut "$SMPROGRAMS\Sūji\Desinstalar o Sūji.lnk" "$INSTDIR\Desinstalar.exe" "" "$INSTDIR\suji.ico" 0

  ; Arquivos .suji: ícone do Sūji e duplo clique abre no editor
  WriteRegStr HKCU "Software\Classes\.suji" "" "Suji.Cifra"
  WriteRegStr HKCU "Software\Classes\.suji" "Content Type" "application/x-suji"
  WriteRegStr HKCU "Software\Classes\Suji.Cifra" "" "Cifra do Sūji"
  WriteRegStr HKCU "Software\Classes\Suji.Cifra\DefaultIcon" "" "$INSTDIR\suji.ico,0"
  WriteRegStr HKCU "Software\Classes\Suji.Cifra\shell\open" "" "Abrir no Sūji Editor"
  WriteRegStr HKCU "Software\Classes\Suji.Cifra\shell\open\command" "" '"${PYW}" -m suji_editor "%1"'
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'

  ; Desinstalador
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  WriteRegStr HKCU "${CHAVE_DESINST}" "DisplayName" "${APP}"
  WriteRegStr HKCU "${CHAVE_DESINST}" "DisplayVersion" "${VERSAO}"
  WriteRegStr HKCU "${CHAVE_DESINST}" "Publisher" "Rpjunior"
  WriteRegStr HKCU "${CHAVE_DESINST}" "DisplayIcon" "$INSTDIR\suji.ico"
  WriteRegStr HKCU "${CHAVE_DESINST}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${CHAVE_DESINST}" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
  WriteRegDWORD HKCU "${CHAVE_DESINST}" "NoModify" 1
  WriteRegDWORD HKCU "${CHAVE_DESINST}" "NoRepair" 1
  WriteRegDWORD HKCU "${CHAVE_DESINST}" "EstimatedSize" 2500000
SectionEnd

Function un.onInit
  ${If} ${FileExists} "$PROFILE\.suji\editor.porta"
    MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "O Sūji Editor parece estar aberto.$\r$\nFeche a janela dele e clique em OK." /SD IDOK IDOK seguir
    Abort
    seguir:
  ${EndIf}
FunctionEnd

Section "Uninstall"
  Delete "$DESKTOP\Sūji Editor.lnk"
  RMDir /r "$SMPROGRAMS\Sūji"
  DeleteRegKey HKCU "Software\Classes\Suji.Cifra"
  ReadRegStr $0 HKCU "Software\Classes\.suji" ""
  ${If} $0 == "Suji.Cifra"
    DeleteRegKey HKCU "Software\Classes\.suji"
  ${EndIf}
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  DeleteRegKey HKCU "${CHAVE_DESINST}"
  DeleteRegKey HKCU "Software\Suji"
  RMDir /r "$INSTDIR"
  MessageBox MB_ICONINFORMATION "O Sūji foi desinstalado.$\r$\nSuas cifras não foram apagadas e continuam na pasta das cifras." /SD IDOK
SectionEnd
