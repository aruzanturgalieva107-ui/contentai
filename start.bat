@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist backend\.venv (echo Сначала запустите setup.bat & pause & exit /b 1)
if not exist frontend\dist (echo Frontend не собран. Запустите setup.bat & pause & exit /b 1)
echo ContentAI запускается на http://127.0.0.1:8000  (остановить: Ctrl+C)
start "" http://127.0.0.1:8000
cd backend
.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
pause
