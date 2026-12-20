"""
Tür tespiti.

TurTespitEdici bir arayüzdür (Protocol). Lokalde Ultralytics ile .pt modeli çalıştıran
UltralyticsTespitEdici kullanılır; canlı sunucuda daha hafif bir gerçekleştirim
(ör. ONNX Runtime) aynı arayüzle takılabilir ve uygulamanın geri kalanı değişmez.
"""

from __future__ import annotations

import gc
import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

from PIL import Image


@dataclass(frozen=True)
class Tespit:
    sinif_id: int
    guven: float
    # Piksel cinsinden sol-üst ve sağ-alt köşe
    x1: float
    y1: float
    x2: float
    y2: float


class TurTespitEdici(Protocol):
    def tespit_et(self, goruntu: Image.Image, guven_esigi: float) -> list[Tespit]: ...


class UltralyticsTespitEdici:
    """Ultralytics YOLO (.pt) modeli. Model ilk istekte yüklenir; eşzamanlı istekler sıraya girer.

    kalici=False ise model her tespitten sonra bellekten bırakılır (düşük bellek modu).
    """

    def __init__(self, model_yolu: Path, kalici: bool = True):
        self._model_yolu = model_yolu
        self._kalici = kalici
        self._model = None
        self._kilit = threading.Lock()

    def _yukle(self):
        if self._model is None:
            from ultralytics import YOLO
            self._model = YOLO(str(self._model_yolu))
        return self._model

    def tespit_et(self, goruntu: Image.Image, guven_esigi: float) -> list[Tespit]:
        with self._kilit:
            model = self._yukle()
            sonuc = model.predict(goruntu, conf=guven_esigi, imgsz=640, device="cpu", verbose=False)[0]
            if not self._kalici:
                self._model = None
                del model
                gc.collect()

        kutular = sonuc.boxes
        return [
            Tespit(
                sinif_id=int(sinif),
                guven=round(float(guven), 4),
                x1=round(float(k[0]), 1), y1=round(float(k[1]), 1),
                x2=round(float(k[2]), 1), y2=round(float(k[3]), 1),
            )
            for k, guven, sinif in zip(kutular.xyxy.tolist(), kutular.conf.tolist(), kutular.cls.tolist())
        ]
