@echo off
setlocal EnableExtensions
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js is not installed or not in PATH.
  echo Install Node.js 22 from https://nodejs.org and try again.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing dependencies...
  call npm install --legacy-peer-deps
  if errorlevel 1 (
    echo [ERROR] Dependency installation failed.
    pause
    exit /b 1
  )
)

node scripts\launch.mjs %*
set "CODE=%ERRORLEVEL%"

if /I "%~1"=="build" pause
if /I "%~1"=="test" pause
if /I "%~1"=="verify" pause
if /I "%~1"=="help" pause

exit /b %CODE%
