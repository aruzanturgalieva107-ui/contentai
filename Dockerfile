# Production-образ ContentAI: один контейнер, один адрес.
# Этап 1 собирает React (Vite), этап 2 запускает FastAPI, который отдаёт и API, и собранный сайт.

# ---------- Этап 1: сборка frontend ----------
FROM node:22-alpine AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ---------- Этап 2: сервер ----------
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1
WORKDIR /app/backend

COPY backend/requirements.txt ./
RUN pip install -r requirements.txt

COPY backend/app ./app
COPY --from=frontend /app/frontend/dist /app/frontend/dist

# Папка data — для SQLite на бесплатном тарифе. Процесс работает от root,
# чтобы без дополнительных настроек писать на постоянный диск Render (/var/data).
RUN mkdir -p /app/backend/data

# Render передаёт порт в переменной PORT; локально по умолчанию 8000.
ENV PORT=8000
EXPOSE 8000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
