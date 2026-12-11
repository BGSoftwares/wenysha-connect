@echo off
rem Brings this computer up to date with GitHub, then starts the school portal.
rem Run it from the project folder (double-click). It never discards your local changes.
set "PATH=C:\Program Files\nodejs;C:\Program Files\Git\cmd;%PATH%"
cd /d "%~dp0"

echo === 1/4  Checking which GitHub project this folder follows ===
for /f "delims=" %%u in ('git remote get-url origin') do set ORIGIN=%%u
echo origin = %ORIGIN%
echo %ORIGIN% | find /i "BGSoftwares/wenysha-connect" >nul
if errorlevel 1 (
    echo.
    echo [STOP] This folder is connected to a different project, so it will never receive the new portal changes.
    echo Fix it with:  git remote set-url origin https://github.com/BGSoftwares/wenysha-connect.git
    pause
    exit /b 1
)

echo.
echo === 2/4  Downloading the latest version ===
git status --porcelain > "%TEMP%\agc_status.txt"
for %%f in ("%TEMP%\agc_status.txt") do if %%~zf GTR 0 (
    echo [STOP] You have unsaved local changes. Save or stash them first:  git stash
    pause
    exit /b 1
)
git checkout main
git pull --ff-only origin main
if errorlevel 1 (
    echo [ERROR] Could not update. Check your internet connection and try again.
    pause
    exit /b 1
)
git log --oneline -3

echo.
echo === 3/4  Installing packages, rebuilding the web pages and updating the database ===
call npm install
rem The backend serves the built copy in the dist folder, so it must be rebuilt after every update.
call npm run build
if errorlevel 1 (
    echo [ERROR] Build failed.
    pause
    exit /b 1
)
backend\venv\Scripts\python backend\manage.py migrate

echo.
echo === 4/4  Starting the portal at http://127.0.0.1:8000 ===
start "AGC backend" cmd /k run_backend.bat
echo.
echo When the page opens press Ctrl+Shift+R once so the browser drops its saved copy of the old pages.
pause
