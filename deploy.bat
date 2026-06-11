@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

REM ============================================================
REM  PRD Cloud Auto Deploy Script
REM ============================================================

set "IMAGE_NAME=prdcloud"
set "IMAGE_TAG=latest"
set "TAR_FILE=prdcloud-image.tar.gz"
set "SERVER_IP=192.168.50.74"
set "SERVER_USER=root"
set "SERVER_PASS=Tiansu12!@"
set "SERVER_PATH=/opt/prdcloud"

echo.
echo ========================================
echo   PRD Cloud Auto Deploy
echo ========================================
echo.

REM Step 1: Build image
echo [1/5] Building Docker image...
docker build -t %IMAGE_NAME%:%IMAGE_TAG% .
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Docker build failed
    exit /b 1
)
echo Done.

REM Step 2: Export image
echo [2/5] Exporting image...
docker save %IMAGE_NAME%:%IMAGE_TAG% | gzip > %TAR_FILE%
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Export failed
    exit /b 1
)
echo Done.

REM Step 3: Create server directory
echo [3/5] Creating server directory...
ssh %SERVER_USER%@%SERVER_IP% "mkdir -p %SERVER_PATH%/data"
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: SSH connection failed
    exit /b 1
)
echo Done.

REM Step 4: Upload image
echo [4/5] Uploading image (this may take a while)...
scp %TAR_FILE% %SERVER_USER%@%SERVER_IP%:%SERVER_PATH%/
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Upload failed
    exit /b 1
)
echo Done.

REM Step 5: Import and restart
echo [5/5] Importing image and restarting container...
ssh %SERVER_USER%@%SERVER_IP% "cd %SERVER_PATH% && docker stop prdcloud 2>/dev/null; docker rm prdcloud 2>/dev/null; docker load < %TAR_FILE% && docker run -d --name prdcloud --restart unless-stopped -p 3456:3456 -v %SERVER_PATH%/data:/app/data %IMAGE_NAME%:%IMAGE_TAG%"
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Container restart failed
    exit /b 1
)
echo Done.

REM Cleanup
del %TAR_FILE% 2>nul

echo.
echo ========================================
echo   Deploy Complete!
echo   Access: http://%SERVER_IP%:3456
echo ========================================
echo.

pause