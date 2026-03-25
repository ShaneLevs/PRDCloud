@echo off
chcp 65001 >nul

cd /d "%~dp0"

if not exist "client\dist\index.html" (
    call npm run build
)

set NODE_ENV=production
cd server && node index.js

pause
