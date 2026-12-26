@echo off
setlocal
cd /d "%~dp0"
set "launcher=bin\Hogwarts-x64.exe"
if /I "%PROCESSOR_ARCHITECTURE%"=="ARM64" set "launcher=bin\Hogwarts-arm64.exe"
if /I "%PROCESSOR_ARCHITEW6432%"=="ARM64" set "launcher=bin\Hogwarts-arm64.exe"
if exist "%launcher%" (
  "%launcher%" %*
  goto :done
)
echo Leave this console open while exploring. Press Ctrl+C to stop.
where node.exe >nul 2>nul && (node serve.mjs --port 59749 & goto :done)
where py.exe >nul 2>nul && (py -3 -B serve.py --port 59749 & goto :done)
where python.exe >nul 2>nul && (python -B serve.py --port 59749 & goto :done)
echo The offline launcher is missing. Install Node.js 18+ or Python 3.8+ to serve a source checkout.
pause
exit /b 1
:done
if errorlevel 1 pause
