@echo off
chcp 65001 >nul
cd /d "%~dp0"
set PYTHONUTF8=1
start "" .venv\Scripts\pythonw.exe -m suji_editor
