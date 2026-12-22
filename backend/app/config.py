"""
Uygulama genelindeki yollar ve ayarlar. Ortam değişkenleriyle değiştirilebilir (Render için).

Tasarım: Ayarlar tek yerdedir (DRY). Bu modülü yalnızca main.py okur ve değerleri servislere parametre
olarak geçirir; servisler config'i içe aktarmaz, yani gizli bir global bağımlılıkları yoktur.
Ortama göre değişen değerler koddan ayrıldığı için aynı imaj yerelde ve sunucuda değişmeden çalışır.
"""

from __future__ import annotations

import os
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]            # SweetBird/
VERI = Path(__file__).resolve().parent / "data"

TUR_DOSYASI = KOK / "species.csv"
METRIK_DOSYASI = VERI / "model_metrics.json"
INAT_DOSYASI = VERI / "tur_inat.json"

# Tespitte kullanılan ana modeller (eğitim kutuları değiştirilmemiş m000 modelleri).
# Genişleme noktası (OCP): buraya eklenen her model /api/tespit'te seçilebilir olur.
MODEL_DOSYALARI: dict[str, Path] = {
    "yolov8n": KOK / "yolo_modelleri_m000" / "yolov8n_m000_s0_best.pt",
    "yolov10n": KOK / "yolo_modelleri_m000" / "yolov10n_m000_s0_best.pt",
}
VARSAYILAN_MODEL = "yolov8n"

# Pay deneyi modelleri: eğitim kutularının alanı %5 / %10 büyütülüp küçültülmüş.
# Yalnızca Eğitim Laboratuvarı'nda kutu boyutunun etkisini göstermek için kullanılır.
PAY_MODELLERI: dict[str, dict[int, Path]] = {
    mimari: {
        pay: KOK / "yolo_modelleri_pay" / mimari / f"{mimari}_{'arti' if pay > 0 else 'eksi'}{abs(pay)}.pt"
        for pay in (-10, -5, 5, 10)
    }
    for mimari in ("yolov8n", "yolov10n")
}

# Yüklenen fotoğraflar ve SQLite veritabanı
DEPOLAMA = Path(os.getenv("SWEETBIRD_DEPOLAMA", KOK / "backend" / "depolama"))
VERITABANI = DEPOLAMA / "sweetbird.db"
YUKLEMELER = DEPOLAMA / "yuklemeler"

# Derlenmiş ön yüz (npm run build). Varsa FastAPI bu klasörü de sunar: canlıda tek servis yeterli olur.
ON_YUZ = Path(os.getenv("SWEETBIRD_ON_YUZ", KOK / "frontend" / "dist"))

# Düşük bellek modu (Render ücretsiz plan, 512 MB): Eğitim Laboratuvarı'nın pay modelleri bellekte
# tutulmaz, her karşılaştırmada sırayla yüklenip işi bitince bırakılır. Daha yavaş ama bellek sınırını aşmaz.
DUSUK_BELLEK = os.getenv("SWEETBIRD_DUSUK_BELLEK", "0") == "1"

AZAMI_DOSYA_BOYUTU = 10 * 1024 * 1024   # 10 MB
AZAMI_KENAR = 1600                      # Saklanan fotoğrafın en uzun kenarı (piksel)
