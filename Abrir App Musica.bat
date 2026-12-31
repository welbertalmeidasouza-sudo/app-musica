@echo off
cd /d "%~dp0"
echo Deixe esta janela aberta enquanto usa o App Musica.
start "" http://localhost:8123
node servidor.js
pause
