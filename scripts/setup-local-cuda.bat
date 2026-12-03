@echo off
REM Finds/creates a Williams AI Project folder, downloads Anything V5 weights for local archive,
REM and points Shortstage at SadTalker if present. Character/video still run via fal cloud GPUs;
REM only lipsync uses local CUDA (SadTalker).

setlocal EnableExtensions
cd /d "%~dp0.."

set "PROJECT="
for %%D in (
  "%USERPROFILE%\Williams_AI_Project"
  "%USERPROFILE%\Williams\Williams_AI_Project"
  "%USERPROFILE%\Documents\Williams_AI_Project"
  "%USERPROFILE%\Williams_AI_Projects"
) do (
  if exist "%%~D\" if not defined PROJECT set "PROJECT=%%~D"
)

if not defined PROJECT (
  set "PROJECT=%USERPROFILE%\Williams_AI_Project"
  echo Creating %PROJECT%
  mkdir "%PROJECT%" 2>nul
)

set "MODELS=%PROJECT%\models"
set "ANYTHING=%MODELS%\anything-v5.safetensors"
mkdir "%MODELS%" 2>nul

echo Project: %PROJECT%
echo Models:  %MODELS%

if exist "%ANYTHING%" (
  echo Anything V5 already present.
) else (
  echo Downloading Anything V5 (~2 GB) into local models folder...
  curl -L --fail --retry 3 -o "%ANYTHING%" "https://huggingface.co/genai-archive/anything-v5/resolve/main/anything-v5.safetensors"
  if errorlevel 1 (
    echo Download failed. You can retry later; fal generation does not need this file.
  ) else (
    echo Downloaded Anything V5.
  )
)

set "SADTALKER="
for %%D in (
  "%PROJECT%\SadTalker"
  "%PROJECT%\sadtalker"
  "%USERPROFILE%\SadTalker"
) do (
  if exist "%%~D\inference.py" if not defined SADTALKER set "SADTALKER=%%~D"
  if exist "%%~D\src\utils\preprocess.py" if not defined SADTALKER set "SADTALKER=%%~D"
)

if not exist ".env.local" (
  if exist ".env.example" copy /y ".env.example" ".env.local" >nul
)

if defined SADTALKER (
  echo Found SadTalker at %SADTALKER%
  powershell -NoProfile -Command ^
    "$p='.env.local'; $c=Get-Content $p -Raw -ErrorAction SilentlyContinue; if ($null -eq $c) { $c='' }; if ($c -notmatch '(?m)^SADTALKER_ROOT=') { Add-Content $p ('SADTALKER_ROOT=' + $env:SADTALKER) } else { $c -replace '(?m)^SADTALKER_ROOT=.*','SADTALKER_ROOT=%SADTALKER%' | Set-Content $p -NoNewline }"
  echo Wrote SADTALKER_ROOT into .env.local
) else (
  echo No SadTalker checkout found under %PROJECT%.
  echo Clone OpenTalker/SadTalker there to enable local CUDA lipsync.
)

echo.
echo Note: Character + video generation use fal.ai (cloud), not this folder.
echo Local CUDA is used only when SadTalker is configured.
pause
endlocal
