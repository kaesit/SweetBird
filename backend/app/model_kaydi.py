"""
Eğitilmiş modellerin metrik kaydı (scripts/extract_metrics.py ile üretilen JSON).

Pay deneyi: aynı veri setiyle eğitilen modellerde yalnızca eğitim kutularının alanı
%5 / %10 büyütülüp küçültülmüştür. Ana (m000) modeller kutulara dokunulmadan eğitilmiştir.

Tasarım: Salt okunur veri erişim sınıfıdır. JSON'un iç yapısını yalnızca bu sınıf bilir. Metrikler her
açılışta .pt dosyalarından okunmaz; bir kez çıkarılıp saklanır, böylece açılışta 10 model yüklenmez.
"""

from __future__ import annotations

import json
from pathlib import Path


class ModelKaydi:
    def __init__(self, dosya: Path):
        self._modeller: list[dict] = json.loads(dosya.read_text(encoding="utf-8"))["modeller"]
        self._sozluk = {m["id"]: m for m in self._modeller}

    def ozetler(self) -> list[dict]:
        """Eğri verisi olmadan tüm modeller."""
        return [{k: v for k, v in m.items() if k != "egri"} for m in self._modeller]

    def ana_model(self, mimari: str) -> dict | None:
        return self._sozluk.get(f"{mimari}-m000")

    def egri(self, model_id: str) -> dict | None:
        model = self._sozluk.get(model_id)
        return None if model is None else {"id": model_id, **model["egri"]}

    def pay_deneyi(self) -> dict[str, list[dict]]:
        """Her mimari için paya göre sıralı metrikler: -10, -5, 0, +5, +10."""
        sonuc: dict[str, list[dict]] = {}
        for m in sorted(self._modeller, key=lambda m: m["pay"]):
            sonuc.setdefault(m["mimari"], []).append({
                "id": m["id"],
                "pay": m["pay"],
                "map50": m["metrikler"]["map50"],
                "map50_95": m["metrikler"]["map50_95"],
            })
        return sonuc
