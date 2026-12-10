@echo off
REM ============================================================
REM  Update and Start LocalAI beta 1.0.0
REM  1) Stops any running LocalAI beta 1.0.0 window
REM  2) Checks Ollama and the local model "smaug"
REM  3) Starts the app
REM ============================================================
setlocal
cd /d "%~dp0"

echo Stopping old LocalAI beta 1.0.0 windows...
taskkill /F /IM "LocalAI beta 1.0.0.exe" >nul 2>&1
taskkill /F /IM electron.exe >nul 2>&1
timeout /t 2 /nobreak >nul

echo Checking Ollama...
ollama list >nul 2>&1
if errorlevel 1 (
  echo Ollama is not running. Start Ollama first, then run this again.
  pause
  exit /b 1
)

ollama list | findstr /i "smaug" >nul
if errorlevel 1 (
  echo Model "smaug" not found. Creating it from the Smaug download...
  ollama cp hf.co/bartowski/Llama-3-Smaug-8B-GGUF:Q4_K_M smaug
)

echo Starting LocalAI beta 1.0.0...
set ELECTRON_RUN_AS_NODE=
start "" "node_modules\electron\dist\electron.exe" .
exit /b 0
