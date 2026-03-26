@echo off
chcp 65001 >nul
echo.
echo ======================================
echo        PRD Cloud Build Script
echo ======================================
echo.

cd /d "%~dp0"

:: Check node_modules
if not exist "node_modules" (
    echo [1/2] Installing dependencies...
    call npm install
) else (
    echo [1/2] Dependencies already installed, skipping
)

:: Build frontend
echo [2/2] Building frontend...
call npm run build

if %ERRORLEVEL% == 0 (
    echo.
    echo ======================================
    echo        Build Success!
    echo ======================================
    echo.
    echo Output directory: dist\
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
