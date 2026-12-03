@echo off
title Shortstage
rem Put a copy of this file on your Desktop.
rem Project folder: C:\Users\William\Downloads\AI-Short-Film-Maker
rem First run clones there if missing; later runs pull then start.

set "APPDIR=C:\Users\William\Downloads\AI-Short-Film-Maker"

where git >nul 2>nul
if errorlevel 1 (
  echo Git is not installed or not on PATH.
  echo Install Git from https://git-scm.com then run this again.
  pause
  exit /b 1
)

if not exist "%APPDIR%\package.json" (
  echo Shortstage not found. Cloning once to:
  echo   %APPDIR%
  git clone https://github.com/william06-23/AI-Short-Film-Maker "%APPDIR%"
  if errorlevel 1 (
    echo Clone failed.
    pause
    exit /b 1
  )
) else (
  echo Updating local Shortstage...
  pushd "%APPDIR%"
  git pull --ff-only origin main
  if errorlevel 1 (
    echo.
    echo git pull failed — your local folder may have edits that conflict.
    echo Fix that in the project folder, or start without updating.
    echo.
    choice /c YN /m "Start Shortstage anyway"
    if errorlevel 2 (
      popd
      exit /b 1
    )
  )
  popd
)

call "%APPDIR%\Start Shortstage.bat"
