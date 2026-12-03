@echo off
title Shortstage
rem Put a copy of this file on your Desktop.
rem It expects the project at: %USERPROFILE%\AI-Short-Film-Maker
rem Clone once if missing:
rem   git clone https://github.com/william06-23/AI-Short-Film-Maker "%USERPROFILE%\AI-Short-Film-Maker"

set "APPDIR=%USERPROFILE%\AI-Short-Film-Maker"

if not exist "%APPDIR%\package.json" (
  echo Shortstage not found at:
  echo   %APPDIR%
  echo.
  echo Cloning from GitHub...
  where git >nul 2>nul
  if errorlevel 1 (
    echo Git is not installed. Install Git, or clone the repo manually to that folder.
    pause
    exit /b 1
  )
  git clone https://github.com/william06-23/AI-Short-Film-Maker "%APPDIR%"
  if errorlevel 1 (
    echo Clone failed.
    pause
    exit /b 1
  )
)

call "%APPDIR%\Start Shortstage.bat"
