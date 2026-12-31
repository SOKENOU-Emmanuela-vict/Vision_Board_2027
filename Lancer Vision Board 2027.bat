@echo off
title Vision Board 2027
cd /d "%~dp0"
echo Lancement de Vision Board 2027...
start "" http://127.0.0.1:8125/
node server.js
pause
