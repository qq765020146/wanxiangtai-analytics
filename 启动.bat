@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
title Wanxiangtai Data Analysis

rem ================= Node.js detection (3 levels) =================
rem 1) prefer runtime\node.exe (portable, auto-downloaded on first run, works offline)
rem 2) else detect Node.js installed on this computer
rem 3) else download official Node.js LTS zip to runtime\ when online
set "NODE_VER=v26.15.1"
set "NODE_EXE="

if exist "runtime\node.exe" (
  set "NODE_EXE=runtime\node.exe"
  goto :RUN
)

where node >nul 2>nul
if not errorlevel 1 (
  set "NODE_EXE=node"
  goto :RUN
)

echo.
echo 未检测到 Node.js，正在首次下载运行环境（约 40MB，只需下载一次）...
echo 下载完成后会保存到 runtime\ 目录，之后可离线使用。
echo.

if not exist "runtime" mkdir "runtime" >nul 2>nul

set "ZIP_FILE=%TEMP%\node-win-x64-%RANDOM%.zip"
set "DOWNLOADED="
call :DOWNLOAD "https://nodejs.org/dist/%NODE_VER%/node-%NODE_VER%-win-x64.zip" "%ZIP_FILE%"
if defined DOWNLOADED goto :EXTRACT
call :DOWNLOAD "https://npmmirror.com/mirrors/node/%NODE_VER%/node-%NODE_VER%-win-x64.zip" "%ZIP_FILE%"
if defined DOWNLOADED goto :EXTRACT
call :DOWNLOAD "https://cdn.npmmirror.com/binaries/node/%NODE_VER%/node-%NODE_VER%-win-x64.zip" "%ZIP_FILE%"
if defined DOWNLOADED goto :EXTRACT

echo.
echo [错误] 下载 Node.js 失败，请检查网络连接后重新双击「启动.bat」。
echo 也可以手动安装 Node.js（https://nodejs.org/zh-cn），或在项目目录下放入 runtime\node.exe。
echo.
pause
exit /b 1

:EXTRACT
echo.
echo 下载完成，正在解压到 runtime\ ...
if exist "runtime\node.exe" del /f /q "runtime\node.exe" >nul 2>nul
rem prefer Windows built-in bsdtar (handles zip), avoid GNU tar from Git
set "TAR_EXE=%SystemRoot%\System32\tar.exe"
if not exist "%TAR_EXE%" set "TAR_EXE="
if not defined TAR_EXE where tar >nul 2>nul
if not defined TAR_EXE if not errorlevel 1 set "TAR_EXE=tar"
if defined TAR_EXE "%TAR_EXE%" -xf "%ZIP_FILE%" -C "runtime" >nul 2>nul
if exist "runtime\node.exe" goto :EXTRACT_OK
for /d %%D in ("runtime\node-v*-win-x64") do if exist "%%~D\node.exe" goto :MOVE_NODE
where powershell >nul 2>nul
if not errorlevel 1 powershell -NoProfile -ExecutionPolicy Bypass -Command "Expand-Archive -LiteralPath '%ZIP_FILE%' -DestinationPath 'runtime' -Force" >nul 2>nul
for /d %%D in ("runtime\node-v*-win-x64") do if exist "%%~D\node.exe" goto :MOVE_NODE
del /f /q "%ZIP_FILE%" >nul 2>nul
echo.
echo [错误] 解压 Node.js 失败，请手动安装 Node.js（https://nodejs.org/zh-cn）后重试。
echo.
pause
exit /b 1

:MOVE_NODE
for /d %%D in ("runtime\node-v*-win-x64") do (
  if exist "%%~D\node.exe" (
    move /y "%%~D\node.exe" "runtime\node.exe" >nul
    rd /s /q "%%~D" >nul 2>nul
  )
)
:EXTRACT_OK
del /f /q "%ZIP_FILE%" >nul 2>nul
if not exist "runtime\node.exe" (
  echo.
  echo [错误] 未找到 runtime\node.exe，请手动安装 Node.js（https://nodejs.org/zh-cn）后重试。
  echo.
  pause
  exit /b 1
)
set "NODE_EXE=runtime\node.exe"
echo 运行环境已就绪。
goto :RUN

:DOWNLOAD
rem %1=url  %2=output file
set "DL_URL=%~1"
set "DL_OUT=%~2"
set "GOT="
if exist "%DL_OUT%" del /f /q "%DL_OUT%" >nul 2>nul
where curl >nul 2>nul
if not errorlevel 1 (
  curl -L --fail --connect-timeout 15 --retry 1 --progress-bar -o "%DL_OUT%" "%DL_URL%"
  if not errorlevel 1 if exist "%DL_OUT%" for %%F in ("%DL_OUT%") do if %%~zF GTR 1000000 set "GOT=1"
)
if defined GOT (
  set "DOWNLOADED=1"
  exit /b 0
)
if exist "%DL_OUT%" del /f /q "%DL_OUT%" >nul 2>nul
where powershell >nul 2>nul
if not errorlevel 1 (
  powershell -NoProfile -ExecutionPolicy Bypass -Command "try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -Uri '%DL_URL%' -OutFile '%DL_OUT%' -UseBasicParsing -TimeoutSec 180 } catch { exit 1 }" >nul 2>nul
  if not errorlevel 1 if exist "%DL_OUT%" for %%F in ("%DL_OUT%") do if %%~zF GTR 1000000 set "GOT=1"
)
if defined GOT set "DOWNLOADED=1"
exit /b 0

:RUN
echo 使用运行环境：%NODE_EXE%
"%NODE_EXE%" server.js
echo.
pause
endlocal
exit /b 0
