"""
Tür tespiti: ADAPTER deseni.

Problem: Uygulama "bu fotoğrafta hangi türler, nerede?" diye sormak ister. Ultralytics kütüphanesi ise
başka bir dil konuşur: predict(...) çağrılır, sonuç PyTorch tensörleri taşıyan bir Results listesidir.
Bu ayrıntılar servislere yayılsaydı kütüphane değiştiğinde hepsi değişirdi.

Desendeki roller:
    Target (beklenen arayüz)   TurTespitEdici           tespit_et(goruntu, guven_esigi) -> list[Tespit]
    Adaptee (uyumsuz sınıf)    ultralytics.YOLO         predict(...)[0].boxes.xyxy / .conf / .cls
    Adapter (çevirmen)         UltralyticsTespitEdici   çağrıyı ve sonucu iki yönde çevirir
    Client (kullanan)          AnalizServisi, KarsilastirmaServisi

Adapter burada yalnızca metot adını değiştirmez:
    parametre    guven_esigi -> conf, ayrıca imgsz ve device gibi kütüphaneye özgü ayarları ekler
    veri biçimi  tensör -> Python sayıları -> Tespit nesnesi
    yaşam döngüsü  modelin ne zaman yüklenip bırakılacağını da saklar

Şu an tek gerçekleştirim var; öyleyse arayüz neden var? Adapter'ın gerekçesi gerçekleştirim sayısı değil,
arayüz uyumsuzluğudur: predict() çıktısı zaten bir yerde çevrilmek zorundadır. Arayüz aynı zamanda makul
bir genişleme noktasıdır (OCP): ONNX Runtime ile çalışan bir sınıf, servislere dokunmadan eklenebilir.
O sınıf yazılmadı, çünkü bugün gerekmiyor (YAGNI).

Facade değil: birçok alt sistemi sadeleştirmez, tek bir sınıfı çevirir.
Decorator değil: nesneye yeni davranış eklemez.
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
    """Katmanlar arasında taşınan tespit sonucu.

    Kütüphaneden bağımsızdır: içinde tensör yoktur. frozen=True olduğu için oluşturulduktan sonra değişmez.
    """
    sinif_id: int
    guven: float
    # Piksel cinsinden sol-üst ve sağ-alt köşe
    x1: float
    y1: float
    x2: float
    y2: float


class TurTespitEdici(Protocol):
    """Servislerin bildiği tek tespit sözleşmesi (Java'daki interface'in karşılığı).

    Protocol yapısal çalışır: aynı imzalı metodu olan sınıf arayüzü gerçekleştirmiş sayılır, bu yüzden
    aşağıdaki sınıfta "implements" benzeri bir ifade görünmez.

    Tek metot içerir (ISP). Gerçekleştirimlerin uyması gereken davranış (LSP):
      - yalnızca guven_esigi ve üzerindeki tespitler döner,
      - koordinatlar verilen görüntünün pikselleri cinsindendir,
      - hiçbir şey bulunamazsa hata değil boş liste döner.
    """

    def tespit_et(self, goruntu: Image.Image, guven_esigi: float) -> list[Tespit]: ...


class UltralyticsTespitEdici:
    """Adapter: Ultralytics YOLO (.pt) modelini TurTespitEdici arayüzüne uydurur.

    Model ilk istekte yüklenir; eşzamanlı istekler sıraya girer.
    kalici=False ise model her tespitten sonra bellekten bırakılır (düşük bellek modu).
    """

    def __init__(self, model_yolu: Path, kalici: bool = True):
        self._model_yolu = model_yolu
        self._kalici = kalici
        self._model = None
        self._kilit = threading.Lock()

    def _yukle(self):
        # Gecikmeli yükleme (lazy loading): kurucu yalnızca dosya yolunu saklar, ağır nesne ilk ihtiyaçta
        # oluşur. Virtual Proxy ile aynı amaç; ayrı bir vekil sınıf yazmaya gerek kalmadı (KISS).
        # import da burada: PyTorch yüklenmeden API açılır ve model gerektirmeyen uçlar hemen yanıt verir.
        if self._model is None:
            from ultralytics import YOLO
            self._model = YOLO(str(self._model_yolu))
        return self._model

    def tespit_et(self, goruntu: Image.Image, guven_esigi: float) -> list[Tespit]:
        # Kilit iki şeyi korur: modelin iki kez yüklenmesini ve aynı model nesnesinin iki iş parçacığından
        # aynı anda kullanılmasını. Bedeli: aynı modele gelen istekler sıraya girer.
        with self._kilit:
            model = self._yukle()
            sonuc = model.predict(goruntu, conf=guven_esigi, imgsz=640, device="cpu", verbose=False)[0]
            if not self._kalici:
                self._model = None
                del model
                gc.collect()

        # Adapter'ın çeviri adımı: buradan sonra kodda Ultralytics'e veya PyTorch'a ait hiçbir tür dolaşmaz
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
