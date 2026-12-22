"""
Eğitim Laboratuvarı: aynı fotoğrafı ana (m000) model ve pay modelleriyle çalıştırıp kutuları karşılaştırır.

Pay modellerinde eğitim kutularının alanı %5 / %10 büyütülüp küçültülmüştür. Burada her modelin en
güvenli kutusu, ana modelin kutusuyla alan oranı ve IoU (kesişim / birleşim) üzerinden karşılaştırılır.
Not: Referans ana modelin tahminidir, elle çizilmiş gerçek kutu değildir.

Tasarım: AnalizServisi ile aynı arayüzü (TurTespitEdici) kullanır ama ayrı bir servistir, çünkü değişme
nedenleri farklıdır (SRP): biri gözlem kaydeder, bu ise hiçbir şey kaydetmeden ölçüm yapar. alan() ve iou()
durum tutmadığı için sınıf metodu değil, tek başına sınanabilen saf fonksiyonlardır.
"""

from __future__ import annotations

import time
from dataclasses import asdict

from .foto import hazirla
from .tespit import Tespit, TurTespitEdici
from .turler import TurKatalogu


def alan(t: Tespit) -> float:
    return max(t.x2 - t.x1, 0) * max(t.y2 - t.y1, 0)


def iou(a: Tespit, b: Tespit) -> float:
    kx1, ky1 = max(a.x1, b.x1), max(a.y1, b.y1)
    kx2, ky2 = min(a.x2, b.x2), min(a.y2, b.y2)
    kesisim = max(kx2 - kx1, 0) * max(ky2 - ky1, 0)
    birlesim = alan(a) + alan(b) - kesisim
    return kesisim / birlesim if birlesim > 0 else 0.0


class KarsilastirmaServisi:
    # Dependency Injection: tespit ediciler hazır gelir (main.py kurar). Servis yalnızca TurTespitEdici
    # arayüzünü bilir (DIP); modelin hangi kütüphaneyle çalıştığını ve bellekte kalıp kalmadığını bilmez.
    def __init__(self, katalog: TurKatalogu, ediciler: dict[str, dict[int, TurTespitEdici]], azami_kenar: int):
        self._katalog = katalog
        self._ediciler = ediciler      # mimari → pay → tespit edici; pay 0 ana modeldir
        self._azami_kenar = azami_kenar

    @property
    def mimariler(self) -> list[str]:
        return list(self._ediciler)

    def _tespit_dto(self, t: Tespit) -> dict:
        return {**asdict(t), "tur": asdict(self._katalog.getir(t.sinif_id))}

    def karsilastir(self, veri: bytes, mimari: str, guven_esigi: float) -> dict:
        foto = hazirla(veri, self._azami_kenar)

        ham: dict[int, tuple[list[Tespit], float]] = {}
        for pay, edici in sorted(self._ediciler[mimari].items()):
            baslangic = time.perf_counter()
            tespitler = edici.tespit_et(foto.goruntu, guven_esigi)
            ham[pay] = (tespitler, round((time.perf_counter() - baslangic) * 1000, 1))

        en_iyiler = {p: max(t, key=lambda x: x.guven) if t else None for p, (t, _) in ham.items()}
        ana = en_iyiler.get(0)

        sonuclar = []
        for pay, (tespitler, sure) in ham.items():
            en = en_iyiler[pay]
            sonuclar.append({
                "model_id": f"{mimari}-m000" if pay == 0 else f"{mimari}-{'arti' if pay > 0 else 'eksi'}{abs(pay)}",
                "pay": pay,
                "sure_ms": sure,
                "tespit_sayisi": len(tespitler),
                "en_iyi": self._tespit_dto(en) if en else None,
                # Ana modelin kutusuna göre: alan oranı (1 = aynı) ve IoU
                "alan_orani": round(alan(en) / alan(ana), 4) if en and ana and alan(ana) > 0 else None,
                "iou": round(iou(en, ana), 4) if en and ana else None,
                "ayni_tur": (en.sinif_id == ana.sinif_id) if en and ana else None,
            })

        return {
            "mimari": mimari,
            "guven_esigi": guven_esigi,
            "genislik": foto.goruntu.width,
            "yukseklik": foto.goruntu.height,
            "sonuclar": sonuclar,
        }
