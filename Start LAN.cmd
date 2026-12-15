@echo off
setlocal
cd /d "%~dp0"
if exist ".tools\node\node.exe" set "PATH=%CD%\.tools\node;%PATH%"
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js is required. Install Node.js or run setup.cmd in this folder.
  pause
  exit /b 1
)
if not exist "node_modules\vite\package.json" (
  echo Installing game dependencies...
  call npm.cmd ci
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
echo Keep this window open while your LAN room is running.
node.exe scripts\lan.mjs --open
if errorlevel 1 pause
