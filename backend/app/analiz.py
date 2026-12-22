"""
Fotoğraf analizi: hazırla → tespit et → EXIF'siz kaydet → gözlem olarak sakla.

İş mantığı katmanı. FastAPI nesnesi kullanmaz (durum kodu, UploadFile yok), SQL de yazmaz (depoyu çağırır).
HTTP'ye tek değindiği yer gozlem_dto'nun ürettiği foto_url yoludur.

FACADE: main.py tek bir çağrı yapar, analiz_et(). Arkasında foto (görüntü hazırlama), tespit edici (model),
depo (veritabanı) ve dosya sistemi belirli bir sırayla çalışır. Uç nokta bu sırayı bilseydi akıştaki her
değişiklik HTTP katmanını da değiştirirdi.

STRATEGY: Aynı iş (tespit) farklı modellerle yapılabilir ve hangisinin kullanılacağı istek anında seçilir.
    Strategy           TurTespitEdici arayüzü
    Somut stratejiler  sözlükteki tespit ediciler: "yolov8n" ve "yolov10n"
    Context            AnalizServisi; stratejiyi yalnızca arayüz üzerinden çağırır
Buradaki iki strateji aynı sınıfın farklı ağırlık dosyalarıyla kurulmuş iki nesnesidir; Ultralytics iki
mimariyi de aynı arayüzle çalıştırdığı için ayrı sınıf yazmak kod tekrarı olurdu (DRY). Yeni model eklemek
config.MODEL_DOSYALARI'na bir satır eklemektir; bu dosyada model adına bakan bir if/else yoktur (OCP).
"""

from __future__ import annotations

import hashlib
import time
import uuid
from dataclasses import asdict
from pathlib import Path

from .foto import exifsiz_kaydet, hazirla
from .gozlem_deposu import GozlemDeposu
from .tespit import TurTespitEdici
from .turler import TurKatalogu


class AnalizServisi:
    # Dependency Injection: servis bağımlılıklarını kendisi kurmaz, kurucusundan hazır alır (main.py kurar).
    # tespit_ediciler'in türü somut sınıf değil arayüzdür (DIP): testte gerçek model yerine sabit sonuç
    # döndüren sahte bir tespit edici verilebilir.
    def __init__(self, katalog: TurKatalogu, depo: GozlemDeposu,
                 tespit_ediciler: dict[str, TurTespitEdici], yuklemeler: Path, azami_kenar: int):
        self._katalog = katalog
        self._depo = depo
        self._tespit_ediciler = tespit_ediciler
        self._yuklemeler = yuklemeler
        self._azami_kenar = azami_kenar
        yuklemeler.mkdir(parents=True, exist_ok=True)

    @property
    def modeller(self) -> list[str]:
        return list(self._tespit_ediciler)

    def analiz_et(self, veri: bytes, model: str, guven_esigi: float) -> dict:
        foto = hazirla(veri, self._azami_kenar)

        # Strategy seçimi: hangi model olduğu yalnızca sözlük anahtarıdır, çağrı hepsinde aynıdır
        baslangic = time.perf_counter()
        tespitler = self._tespit_ediciler[model].tespit_et(foto.goruntu, guven_esigi)
        sure_ms = round((time.perf_counter() - baslangic) * 1000, 1)

        # Aynı fotoğraf yeniden analiz edilirse yeni gözlem açılmaz, mevcut kayıt güncellenir
        ozet = hashlib.sha256(veri).hexdigest()
        onceki = self._depo.ozetle_bul(ozet)
        if onceki is not None:
            self._depo.yeniden_analiz(onceki["id"], model=model, guven_esigi=guven_esigi,
                                      sure_ms=sure_ms, tespitler=tespitler)
            return {**self.gozlem_dto(self._depo.getir(onceki["id"])), "yeniden_analiz": True}

        dosya = f"{uuid.uuid4().hex}.jpg"
        exifsiz_kaydet(foto.goruntu, self._yuklemeler / dosya)

        gozlem_id = self._depo.ekle(
            ozet=ozet, cekim_tarihi=foto.cekim_tarihi, enlem=foto.enlem, boylam=foto.boylam,
            model=model, guven_esigi=guven_esigi, sure_ms=sure_ms,
            genislik=foto.goruntu.width, yukseklik=foto.goruntu.height,
            dosya=dosya, tespitler=tespitler,
        )
        return {**self.gozlem_dto(self._depo.getir(gozlem_id)), "yeniden_analiz": False}

    def gozlem_dto(self, gozlem: dict) -> dict:
        """Tespitlere tür adlarını ekler; dosya adını ve içerik özetini dışarıya açmaz."""
        dto = {k: v for k, v in gozlem.items() if k not in ("dosya", "ozet")}
        dto["foto_url"] = f"/api/gozlemler/{gozlem['id']}/foto"
        dto["tespitler"] = [
            {
                **{k: v for k, v in t.items() if k not in ("id", "gozlem_id")},
                "tur": asdict(self._katalog.getir(t["sinif_id"])),
            }
            for t in gozlem.get("tespitler", [])
        ]
        return dto

    def foto_yolu(self, gozlem: dict) -> Path:
        return self._yuklemeler / gozlem["dosya"]

    def sil(self, gozlem_id: int) -> bool:
        """Gözlem kaydını ve EXIF'siz fotoğraf kopyasını siler."""
        dosya = self._depo.sil(gozlem_id)
        if dosya is None:
            return False
        (self._yuklemeler / dosya).unlink(missing_ok=True)
        return True

    def csv_satirlari(self) -> list[list[str]]:
        """Gözlemleri iNaturalist'in CSV içe aktarma sütunlarıyla (+ model bilgisi) döndürür.

        Her gözlem için en yüksek güvenli tespit kullanılır; tespiti olmayan gözlemler atlanır.
        """
        satirlar = [["Species name", "Date", "Latitude", "Longitude", "Description", "Tags",
                     "Türkçe ad", "Güven", "Model", "Gözlem no"]]
        for g in self._depo.tumu():
            if not g["tespitler"]:
                continue
            en_iyi = g["tespitler"][0]
            tur = self._katalog.getir(en_iyi["sinif_id"])
            tarih = (g["cekim_tarihi"] or g["olusturma"])[:10]
            satirlar.append([
                tur.bilimsel_ad, tarih,
                "" if g["enlem"] is None else f"{g['enlem']:.6f}",
                "" if g["boylam"] is None else f"{g['boylam']:.6f}",
                f"Sweet Bird ({g['model']}) ile tespit edildi, güven %{en_iyi['guven'] * 100:.1f}",
                "SweetBird", tur.turkce_ad, f"{en_iyi['guven']:.4f}", g["model"], str(g["id"]),
            ])
        return satirlar
