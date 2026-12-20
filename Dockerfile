# Sweet Bird — tek kapsayıcı: derlenmiş React ön yüzü + FastAPI arka ucu

# 1) Ön yüzü derle
FROM node:20-alpine AS on_yuz
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# 2) Python çalışma ortamı
FROM python:3.11-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    SWEETBIRD_DEPOLAMA=/var/data \
    YOLO_CONFIG_DIR=/tmp/Ultralytics

# OpenCV (Ultralytics bağımlılığı) için gereken sistem kütüphaneleri
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
# PyTorch'un yalnızca CPU sürümü: imaj ~2 GB küçülür (sunucuda GPU yok)
RUN pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
COPY backend/requirements.txt backend/requirements.txt
RUN pip install -r backend/requirements.txt

COPY species.csv ./
COPY yolo_modelleri_m000/ yolo_modelleri_m000/
COPY yolo_modelleri_pay/ yolo_modelleri_pay/
COPY backend/app/ backend/app/
COPY --from=on_yuz /app/frontend/dist frontend/dist

EXPOSE 8000
# Render PORT değişkenini kendisi verir; lokalde 8000 kullanılır
CMD ["sh", "-c", "python -m uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port ${PORT:-8000}"]
