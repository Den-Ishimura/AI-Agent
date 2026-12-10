@echo off
REM ============================================================
REM  Launch the packaged Local Agent application from dist\win-unpacked.
REM ============================================================
setlocal
set ELECTRON_RUN_AS_NODE=

set "APP_EXE=%~dp0dist\win-unpacked\LocalAI beta 1.0.0.exe"
if not exist "%APP_EXE%" (
  echo Packaged Local Agent is missing.
  echo Build it first by running: npm run build
  pause
  exit /b 1
)

echo Starting packaged Local Agent...
start "" "%APP_EXE%"
exit /b 0
