@echo off
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed.
    echo Download and install Node.js LTS from https://nodejs.org/
    pause
    exit /b 1
)

echo =========================================
echo   CatCode - AMCAT ^& SHL Automata Prep
echo =========================================
echo Starting server on http://localhost:3456 ...
echo Close this window or press Ctrl+C to stop.

start "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:3456"
node server.js
pause
