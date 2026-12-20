"""
Genel Bakış sayfasındaki kuş görsellerini üretir (bir kez çalıştırılır, çıktılar repoda durur).

1. Kuşun kutusunu kendi YOLOv10n m000 modelimiz bulur.
2. SAM 2.1 bu kutuyu ipucu olarak alıp kuşu piksel düzeyinde ayırır.
3. kizilgerdan.png yazılır: arka planı şeffaf gerçek fotoğraf.

Kaynak fotoğraf: "Erithacus rubecula with cocked head", Francis C. Franklin, CC BY-SA 3.0,
https://commons.wikimedia.org/wiki/File:Erithacus_rubecula_with_cocked_head.jpg
Türetilen PNG de CC BY-SA 3.0 lisanslıdır.

Kullanım:
    python backend/scripts/kus_gorselleri.py <foto.jpg> <sam2.1_b.pt> <cikti_klasoru>
"""

from __future__ import annotations

import sys
import warnings
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

warnings.filterwarnings("ignore")

KOK = Path(__file__).resolve().parents[2]
TESPIT_MODELI = KOK / "yolo_modelleri_m000" / "yolov10n_m000_s0_best.pt"
HEDEF_YUKSEKLIK = 1400


def kutu_bul(foto: Image.Image) -> list[float]:
    from ultralytics import YOLO
    sonuc = YOLO(str(TESPIT_MODELI)).predict(foto, conf=0.25, device="cpu", verbose=False)[0]
    if len(sonuc.boxes) == 0:
        raise SystemExit("Fotoğrafta kuş bulunamadı.")
    en_iyi = int(sonuc.boxes.conf.argmax())
    sinif = sonuc.names[int(sonuc.boxes.cls[en_iyi])]
    print(f"YOLOv10n: {sinif} (%{float(sonuc.boxes.conf[en_iyi]) * 100:.1f})")
    return sonuc.boxes.xyxy[en_iyi].tolist()


def maske_cikar(foto: Image.Image, sam_yolu: str, kutu: list[float]) -> np.ndarray:
    from ultralytics import SAM
    sonuc = SAM(sam_yolu)(np.array(foto)[:, :, ::-1], bboxes=[kutu], device="cpu", verbose=False)[0]
    maske = sonuc.masks.data[0].cpu().numpy().astype(np.float32)

    # En büyük bağlı bileşeni tut (dal parçaları gibi kopuk adacıkları at)
    import cv2
    adet, etiketler, istat, _ = cv2.connectedComponentsWithStats((maske > 0.5).astype(np.uint8), 8)
    if adet > 2:
        en_buyuk = 1 + int(np.argmax(istat[1:, cv2.CC_STAT_AREA]))
        maske = (etiketler == en_buyuk).astype(np.float32)
    return maske


def kenar_yumusat(maske: np.ndarray) -> np.ndarray:
    m = Image.fromarray((maske * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))
    return np.asarray(m, dtype=np.float32) / 255


def kirp_ve_olcekle(rgba: Image.Image) -> Image.Image:
    sinir = rgba.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    pay = 24
    sinir = (max(sinir[0] - pay, 0), max(sinir[1] - pay, 0),
             min(sinir[2] + pay, rgba.width), min(sinir[3] + pay, rgba.height))
    kirpik = rgba.crop(sinir)
    if kirpik.height > HEDEF_YUKSEKLIK:
        oran = HEDEF_YUKSEKLIK / kirpik.height
        kirpik = kirpik.resize((round(kirpik.width * oran), HEDEF_YUKSEKLIK), Image.LANCZOS)
    return kirpik


def gercek_png(foto: Image.Image, alfa: np.ndarray) -> Image.Image:
    rgba = foto.convert("RGBA")
    rgba.putalpha(Image.fromarray((alfa * 255).astype(np.uint8)))
    return kirp_ve_olcekle(rgba)


def main() -> None:
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    foto_yolu, sam_yolu, cikti = sys.argv[1], sys.argv[2], Path(sys.argv[3])
    cikti.mkdir(parents=True, exist_ok=True)

    foto = Image.open(foto_yolu).convert("RGB")
    kutu = kutu_bul(foto)
    maske = maske_cikar(foto, sam_yolu, kutu)
    alfa = kenar_yumusat(maske)
    print(f"Maske: %{maske.mean() * 100:.1f} kaplama")

    gercek = gercek_png(foto, alfa)
    gercek.save(cikti / "kizilgerdan.png", optimize=True)
    print(f"Yazıldı: {gercek.size} → {cikti / 'kizilgerdan.png'}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
