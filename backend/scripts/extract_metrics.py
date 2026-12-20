"""
Model dosyalarındaki (.pt) eğitim sonuçlarını tek bir JSON dosyasına çıkarır.

Ultralytics, her checkpoint'in içine son doğrulama metriklerini (train_metrics) ve
epoch epoch eğitim geçmişini (train_results) kaydeder. Bunları uygulama her açıldığında
10 ayrı .pt dosyasını yükleyerek okumak yavaş ve bellek açısından pahalı olduğu için
bir kez çıkarıp app/data/model_metrics.json olarak saklıyoruz. Böylece canlı sunucuda
yalnızca tespitte kullanılan iki m000 modelinin bulunması yeterli olur.

Kullanım (SweetBird klasöründen):
    python backend/scripts/extract_metrics.py
"""

from __future__ import annotations

import json
import sys
import warnings
from pathlib import Path

warnings.filterwarnings("ignore")

KOK = Path(__file__).resolve().parents[2]          # SweetBird/
CIKTI = KOK / "backend" / "app" / "data" / "model_metrics.json"

# Pay: eğitim kutularının alanının yüzde kaç değiştirildiği. 0 = ana (m000) modeller.
MODELLER = [
    ("yolov8n", 0, "yolo_modelleri_m000/yolov8n_m000_s0_best.pt"),
    ("yolov10n", 0, "yolo_modelleri_m000/yolov10n_m000_s0_best.pt"),
    ("yolov8n", -10, "yolo_modelleri_pay/yolov8n/yolov8n_eksi10.pt"),
    ("yolov8n", -5, "yolo_modelleri_pay/yolov8n/yolov8n_eksi5.pt"),
    ("yolov8n", 5, "yolo_modelleri_pay/yolov8n/yolov8n_arti5.pt"),
    ("yolov8n", 10, "yolo_modelleri_pay/yolov8n/yolov8n_arti10.pt"),
    ("yolov10n", -10, "yolo_modelleri_pay/yolov10n/yolov10n_eksi10.pt"),
    ("yolov10n", -5, "yolo_modelleri_pay/yolov10n/yolov10n_eksi5.pt"),
    ("yolov10n", 5, "yolo_modelleri_pay/yolov10n/yolov10n_arti5.pt"),
    ("yolov10n", 10, "yolo_modelleri_pay/yolov10n/yolov10n_arti10.pt"),
]

# Grafik için her epoch'ta tutulacak eğri alanları
EGRI_ALANLARI = {
    "metrics/mAP50(B)": "map50",
    "metrics/mAP50-95(B)": "map50_95",
    "metrics/precision(B)": "precision",
    "metrics/recall(B)": "recall",
    "val/box_loss": "val_box_loss",
}


def model_kimligi(mimari: str, pay: int) -> str:
    if pay == 0:
        return f"{mimari}-m000"
    return f"{mimari}-{'arti' if pay > 0 else 'eksi'}{abs(pay)}"


def yuvarla(deger: float) -> float:
    return round(float(deger), 4)


def main() -> None:
    import torch

    sonuc = []
    for mimari, pay, goreli_yol in MODELLER:
        yol = KOK / goreli_yol
        if not yol.exists():
            print(f"UYARI: bulunamadı, atlanıyor: {goreli_yol}")
            continue

        ck = torch.load(yol, map_location="cpu", weights_only=False)
        metrikler = ck.get("train_metrics") or {}
        gecmis = ck.get("train_results") or {}
        argumanlar = ck.get("train_args") or {}

        sonuc.append({
            "id": model_kimligi(mimari, pay),
            "mimari": mimari,
            "pay": pay,
            "ana_model": pay == 0,
            "dosya": goreli_yol,
            "egitim_tarihi": ck.get("date"),
            "epoch": argumanlar.get("epochs"),
            "goruntu_boyutu": argumanlar.get("imgsz"),
            "metrikler": {
                "precision": yuvarla(metrikler.get("metrics/precision(B)", 0)),
                "recall": yuvarla(metrikler.get("metrics/recall(B)", 0)),
                "map50": yuvarla(metrikler.get("metrics/mAP50(B)", 0)),
                "map50_95": yuvarla(metrikler.get("metrics/mAP50-95(B)", 0)),
                "val_box_loss": yuvarla(metrikler.get("val/box_loss", 0)),
            },
            "egri": {
                hedef: [yuvarla(v) for v in gecmis.get(kaynak, [])]
                for kaynak, hedef in EGRI_ALANLARI.items()
            },
        })
        print(f"{model_kimligi(mimari, pay):<16} mAP50={sonuc[-1]['metrikler']['map50']:.4f}  "
              f"mAP50-95={sonuc[-1]['metrikler']['map50_95']:.4f}")

    CIKTI.parent.mkdir(parents=True, exist_ok=True)
    CIKTI.write_text(json.dumps({"modeller": sonuc}, ensure_ascii=False), encoding="utf-8")
    print(f"\n{len(sonuc)} model yazıldı → {CIKTI.relative_to(KOK)}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
