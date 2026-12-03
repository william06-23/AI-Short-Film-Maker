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

where git >nul 2>nul
if not errorlevel 1 (
  if exist ".git\" (
    echo Updating from GitHub...
    git pull --ff-only origin main
    if errorlevel 1 (
      echo git pull failed — starting with your current local files.
    )
  )
)

if not exist "node_modules\" (
  echo Installing dependencies...
  call npm install
  if errorlevel 1 (
    echo npm install failed.
    pause
    exit /b 1
  )
) else (
  call npm install --prefer-offline
)

if not exist ".env.local" (
  if exist ".env.example" (
    copy /y ".env.example" ".env.local" >nul
    echo Created .env.local from .env.example — add FAL_KEY / password if you use host unlock.
  )
)

REM Auto-wire SadTalker if a Williams AI Project checkout exists.
for %%D in (
  "%USERPROFILE%\Williams_AI_Project\SadTalker"
  "%USERPROFILE%\Williams\Williams_AI_Project\SadTalker"
  "%USERPROFILE%\Documents\Williams_AI_Project\SadTalker"
  "%USERPROFILE%\Williams_AI_Projects\SadTalker"
) do (
  if exist "%%~D\" (
    findstr /b /c:"SADTALKER_ROOT=" ".env.local" >nul 2>nul
    if errorlevel 1 (
      echo SADTALKER_ROOT=%%~D>> ".env.local"
      echo Linked SadTalker at %%~D
    )
  )
)

echo Starting Shortstage at http://127.0.0.1:3848
echo Port 3847 is left alone: Cursor often keeps an old preview there.
echo Image default: Anything V5 local. Lipsync: SadTalker if SADTALKER_ROOT is set.
start "" "http://127.0.0.1:3848"
call npm run dev
pause
