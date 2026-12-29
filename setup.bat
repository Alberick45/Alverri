@echo off
rem First-time setup. Needs the internet once to download the Python packages.
cd /d "%~dp0"
where py >nul 2>nul || (echo Install Python 3.11 or newer from python.org, then run this again. & pause & exit /b 1)
if not exist .venv (py -m venv .venv || goto failed)
.venv\Scripts\python -m pip install -r backend\requirements.txt || goto failed
if exist frontend\dist\index.html goto done
where npm >nul 2>nul || (echo Install Node.js 18 or newer from nodejs.org, or download the release zip which does not need it. & pause & exit /b 1)
cd frontend
call npm ci || goto failed
call npm run build || goto failed
cd ..
:done
echo.
echo Setup finished. Double-click start.bat to open Alverri.
pause
exit /b 0
:failed
echo.
echo Setup did not finish. The message above says why.
pause
exit /b 1
