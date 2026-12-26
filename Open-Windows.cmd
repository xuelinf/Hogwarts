@echo off
setlocal
cd /d "%~dp0"
echo Leave this console open while exploring. Press Ctrl+C to stop.
where node.exe >nul 2>nul && (node serve.mjs --port 59741 & goto :done)
where py.exe >nul 2>nul && (py -3 -B serve.py --port 59741 & goto :done)
where python.exe >nul 2>nul && (python -B serve.py --port 59741 & goto :done)
echo Python 3.8+ or Node.js 18+ is required to serve the files locally.
pause
goto :eof
:done
if errorlevel 1 pause
