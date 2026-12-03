@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 22.15 or newer is required. Install it from https://nodejs.org
  pause
  exit /b 1
)
echo CharacterForge: http://127.0.0.1:4317
echo Keep this window open while using the studio.
node --env-file-if-exists=.env server/index.mjs
pause
