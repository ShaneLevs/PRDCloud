@echo off
chcp 65001 >nul

:: PRD Cloud Launcher
:: This script starts the PRD Cloud server for document and prototype viewing.
:: If the client is not built, it will run 'npm run build' first.

cd /d "%~dp0"

:: Check if port 3456 is already in use
netstat -ano | findstr ":3456.*LISTENING" >nul
if %errorlevel% equ 0 (
    echo.
    echo [ERROR] Port 3456 is already in use. Close the running PRD Cloud instance first.
    echo.
    pause
    exit /b 1
)

if not exist "dist\index.html" (
    echo Building...
    call npm run build
    if %errorlevel% neq 0 (
        echo [ERROR] Build failed.
        pause
        exit /b 1
    )
)

echo Starting PRD Cloud server...
set NODE_ENV=production
node server.js

pause
