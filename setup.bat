@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo === ContentAI: установка ===

where python >nul 2>nul || (echo [Ошибка] Python не найден. Установите Python 3.11+ с python.org и отметьте "Add python.exe to PATH". & pause & exit /b 1)
where npm >nul 2>nul || (echo [Ошибка] Node.js не найден. Установите Node.js LTS с nodejs.org. & pause & exit /b 1)

echo.
echo [1/4] Виртуальное окружение Python...
if not exist backend\.venv python -m venv backend\.venv || (pause & exit /b 1)

echo [2/4] Зависимости backend...
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt || (pause & exit /b 1)

if not exist backend\.env (
  copy backend\.env.example backend\.env >nul
  echo Создан файл backend\.env — впишите в него GEMINI_API_KEY.
)

echo [3/4] Зависимости frontend...
pushd frontend
call npm install || (popd & pause & exit /b 1)

echo [4/4] Сборка frontend...
call npm run build || (popd & pause & exit /b 1)
popd

echo.
echo Готово. Укажите ключ в backend\.env и запустите start.bat
pause
