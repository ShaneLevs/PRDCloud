@echo off
chcp 65001 >nul

:: PRD Cloud Launcher
:: This script starts the PRD Cloud server for document and prototype viewing.
:: If the client is not built, it will run 'npm run build' first.

cd /d "%~dp0"

if not exist "client\dist\index.html" (
    echo Building client...
    call npm run build
)

set NODE_ENV=production
cd server && node index.js

pause
