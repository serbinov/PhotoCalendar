@echo off
setlocal EnableExtensions
cd /d "%~dp0"

set "MODE=%~1"
if "%MODE%"=="" set "MODE=dev"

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

if /I "%MODE%"=="dev"     goto dev
if /I "%MODE%"=="build"   goto build
if /I "%MODE%"=="preview" goto preview
if /I "%MODE%"=="test"    goto test
if /I "%MODE%"=="verify"  goto verify
goto help

:dev
echo Starting dev server: http://localhost:3000
start "" cmd /c "timeout /t 4 >nul & start http://localhost:3000"
call npm run dev
goto end

:build
call npm run build
goto end

:preview
echo Building static export...
call npm run build
if errorlevel 1 goto end
echo Starting preview: http://localhost:3000
start "" cmd /c "timeout /t 3 >nul & start http://localhost:3000"
call npm start
goto end

:test
call npm run test
pause
goto end

:verify
call npm run verify
pause
goto end

:help
echo Usage: start.bat [dev^|build^|preview^|test^|verify]
echo.
echo   dev      start development server on http://localhost:3000 (default)
echo   build    create static export in .\out
echo   preview  build and serve the static export
echo   test     run unit tests
echo   verify   lint + typecheck + test + build
pause
goto end

:end
endlocal
