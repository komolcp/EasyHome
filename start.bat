@echo off
rem Starts the app locally (needs Python, and internet for Three.js)
cd /d "%~dp0"
start "" http://localhost:8765/
python tools\serve.py 8765
