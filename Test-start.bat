@echo off
chcp 65001 >nul

:: PRD Cloud Launcher
:: This script starts the PRD Cloud server for document and prototype viewing.
:: If the client is not built, it will run 'npm run build' first.

cd /d "%~dp0"

if not exist "dist\index.html" (
    echo Building...
    call npm run build
)

set NODE_ENV=production
node server.js

pause
