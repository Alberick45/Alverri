@echo off
cd /d "%~dp0"
rem use setup.bat's private Python if it is there, otherwise the one already installed
set "PY=.venv\Scripts\python.exe"
if not exist %PY% set "PY=py"
%PY% -c "import fastapi, uvicorn, pypdf, docx, pydantic_settings" >nul 2>nul || (echo Run setup.bat first. & pause & exit /b 1)
%PY% scripts\start.py || pause
