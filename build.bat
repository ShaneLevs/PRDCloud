@echo off
chcp 65001 >nul
echo.
echo ======================================
echo        PRD Cloud Build Script
echo ======================================
echo.

cd /d "%~dp0"

:: Check root node_modules
if not exist "node_modules" (
    echo [1/4] Installing root dependencies...
    call npm install
) else (
    echo [1/4] Root dependencies already installed, skipping
)

:: Check server node_modules
if not exist "server\node_modules" (
    echo [2/4] Installing server dependencies...
    cd server && call npm install && cd ..
) else (
    echo [2/4] Server dependencies already installed, skipping
)

:: Check client node_modules
if not exist "client\node_modules" (
    echo [3/4] Installing client dependencies...
    cd client && call npm install && cd ..
) else (
    echo [3/4] Client dependencies already installed, skipping
)

:: Build frontend
echo [4/4] Building frontend...
call npm run build

if %ERRORLEVEL% == 0 (
    echo.
    echo ======================================
    echo        Build Success!
    echo ======================================
    echo.
    echo Output directory: client\dist\
    echo.
    echo To start server:
    echo   - Double-click start.bat
    echo   - Or run: npm run lan
    echo.
) else (
    echo.
    echo ======================================
    echo        Build Failed!
    echo ======================================
    echo.
    echo Please check error messages above.
    echo.
)

pause
