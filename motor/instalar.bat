@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo === Instalando o motor do Suji (pode levar alguns minutos) ===
where uv >nul 2>nul || powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
set "PATH=%USERPROFILE%\.local\bin;%PATH%"
uv venv --python 3.11 .venv || goto erro
uv pip install --python .venv\Scripts\python.exe -e . || goto erro
echo.
echo === Instalacao concluida! Agora use o arquivo suji.bat ===
pause
exit /b 0
:erro
echo.
echo *** Algo deu errado. Tire um print desta janela e mande para o Claude. ***
pause
exit /b 1
