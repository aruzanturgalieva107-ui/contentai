@echo off
chcp 65001 >nul
cd /d "%~dp0"
rem Режим разработки: backend с автоперезагрузкой + Vite dev server с hot reload
start "ContentAI backend" cmd /k "cd backend && .venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000"
start "ContentAI frontend" cmd /k "cd frontend && npm run dev"
timeout /t 4 >nul
start "" http://localhost:5173
