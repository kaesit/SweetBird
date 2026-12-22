"""
Modelin tanıdığı 25 kuş türünün kataloğu (species.csv).

Tasarım: Tür adlarının tek doğruluk kaynağıdır (DRY). Diğer modüller yalnızca sinif_id taşır, adı buradan
sorar; bir Türkçe ad düzeltilecekse tek satır değişir. Dosya açılışta bir kez okunur, Tur nesneleri
değiştirilemez (frozen), bu yüzden istekler arasında kilitsiz paylaşılabilir.
"""

from __future__ import annotations

import csv
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Tur:
    sinif_id: int
    bilimsel_ad: str
    turkce_ad: str
    ingilizce_ad: str


class TurKatalogu:
    def __init__(self, dosya: Path):
        with dosya.open(encoding="utf-8-sig", newline="") as f:
            self._turler = {
                int(satir["class_id"]): Tur(
                    sinif_id=int(satir["class_id"]),
                    bilimsel_ad=satir["scientific_name"],
                    turkce_ad=satir["turkish_name"],
                    ingilizce_ad=satir["english_name"],
                )
                for satir in csv.DictReader(f)
            }

    def listele(self) -> list[Tur]:
        return [self._turler[i] for i in sorted(self._turler)]

    def getir(self, sinif_id: int) -> Tur | None:
        return self._turler.get(sinif_id)

    def __len__(self) -> int:
        return len(self._turler)
