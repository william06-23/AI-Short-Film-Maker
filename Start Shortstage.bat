@echo off
title Shortstage
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed or not on PATH.
  echo Install it from https://nodejs.org then run this again.
  pause
  exit /b 1
)

if not exist "package.json" (
  echo Could not find Shortstage here:
  echo %cd%
  pause
  exit /b 1
)

if not exist "node_modules\" (
  echo Installing dependencies...
  call npm install
  if errorlevel 1 (
    echo npm install failed.
    pause
    exit /b 1
  )
)

if not exist ".env.local" (
  if exist ".env.example" (
    copy /y ".env.example" ".env.local" >nul
    echo Created .env.local from .env.example — add FAL_KEY / password if you use host unlock.
  )
)

echo Starting Shortstage at http://127.0.0.1:3847
start "" "http://127.0.0.1:3847"
call npm run dev
pause
