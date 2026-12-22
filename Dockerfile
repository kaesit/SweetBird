# Sweet Bird — tek kapsayıcı: derlenmiş React ön yüzü + FastAPI arka ucu
#
# Neden tek kapsayıcı? Ön yüz derlendikten sonra yalnızca statik dosyadır; onu sunmak için ikinci bir sunucu
# çalıştırmak ek bellek, ek dağıtım ve CORS ayarı demektir. FastAPI aynı adresten ikisini de sunar (KISS).
#
# İmaj ve bellek için alınan önlemler:
#   1. Çok aşamalı derleme: Node.js ve node_modules yalnızca ilk aşamadadır, son imaja girmez.
#   2. PyTorch'un CPU sürümü: sunucuda GPU olmadığı için CUDA kütüphaneleri indirilmez.
#   3. Katman sırası: seyrek değişen önce (bağımlılıklar, modeller), sık değişen sonra (uygulama kodu).
#      Yalnızca kod değiştiğinde Docker önceki katmanları önbellekten alır, PyTorch yeniden kurulmaz.
#   4. .dockerignore: .git, node_modules, rapor ve kullanıcı verisi derleme bağlamına gönderilmez.
#   5. Çalışma anında bellek: SWEETBIRD_DUSUK_BELLEK=1 iken pay modelleri sırayla yüklenip bırakılır
#      (backend/app/tespit.py, kalici=False). Değer render.yaml'da verilir, imajın içine gömülmez.

# 1) Ön yüzü derle
FROM node:20-alpine AS on_yuz
WORKDIR /app/frontend
# Önce yalnızca bağımlılık listesi: kaynak kod değişince npm ci yeniden çalışmaz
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

# Modeller uygulama kodundan önce: kod değişince ~60 MB'lık bu katmanlar yeniden oluşturulmaz
COPY species.csv ./
COPY yolo_modelleri_m000/ yolo_modelleri_m000/
COPY yolo_modelleri_pay/ yolo_modelleri_pay/
COPY backend/app/ backend/app/
COPY --from=on_yuz /app/frontend/dist frontend/dist

EXPOSE 8000
# Render PORT değişkenini kendisi verir; lokalde 8000 kullanılır
CMD ["sh", "-c", "python -m uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port ${PORT:-8000}"]
