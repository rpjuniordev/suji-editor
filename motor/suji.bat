@echo off
chcp 65001 >nul
cd /d "%~dp0"
set PYTHONUTF8=1
set "ENTRADA=%~1"
if "%ENTRADA%"=="" set /p "ENTRADA=Arraste um arquivo de audio para esta janela ou cole um link do YouTube e tecle Enter: "
set ENTRADA=%ENTRADA:"=%
for /f "usebackq delims=" %%D in (`powershell -NoProfile -Command "[Environment]::GetFolderPath('MyDocuments')"`) do set "DOCS=%%D"
if not defined DOCS set "DOCS=%USERPROFILE%\Documents"
set "SAIDA=%DOCS%\Suji\Cifras"
.venv\Scripts\python.exe -m suji_motor "%ENTRADA%" --saida "%SAIDA%" %2 %3 %4 %5 %6
if errorlevel 1 (
  echo *** Algo deu errado. Tire um print desta janela e mande para o Claude. ***
) else (
  start "" "%SAIDA%"
)
pause
