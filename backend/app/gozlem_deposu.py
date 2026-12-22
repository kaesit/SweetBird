"""
Analiz edilen fotoğrafların (gözlemlerin) ve tespitlerin SQLite deposu.

REPOSITORY deseni (GoF'un 23 deseninden biri değil, veri erişimi için bir mimari desendir):
gözlemlerle ilgili bütün SQL bu sınıftadır. Servisler tablo ve sütun adı bilmez; ekle(), listele(), sil()
gibi iş diline yakın metotlar çağırır. Kazanç:
  - SRP: şema değişirse değişecek yer burasıdır.
  - Low coupling: SQLite'tan başka bir veritabanına geçiş bu sınıfta kalır.
  - Güvenlik: kullanıcı değerleri SQL metnine eklenmez, hep "?" parametresiyle geçer.

Veri bütünlüğü SOLID ile değil transaction ile sağlanır: yazma işlemleri "with self._baglanti" bloğundadır,
hata olursa tamamı geri alınır. Yani tespitleri yazılamamış yarım bir gözlem kalmaz.
"""

from __future__ import annotations

import sqlite3
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .tespit import Tespit

_SEMA = """
CREATE TABLE IF NOT EXISTS gozlemler (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    olusturma    TEXT    NOT NULL,
    cekim_tarihi TEXT,
    enlem        REAL,
    boylam       REAL,
    model        TEXT    NOT NULL,
    guven_esigi  REAL    NOT NULL,
    sure_ms      REAL    NOT NULL,
    genislik     INTEGER NOT NULL,
    yukseklik    INTEGER NOT NULL,
    dosya        TEXT    NOT NULL,
    ozet         TEXT              -- yüklenen dosyanın SHA-256 özeti; aynı fotoğraf iki kez sayılmasın
);
CREATE TABLE IF NOT EXISTS tespitler (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    gozlem_id INTEGER NOT NULL REFERENCES gozlemler(id) ON DELETE CASCADE,
    sinif_id  INTEGER NOT NULL,
    guven     REAL    NOT NULL,
    x1 REAL NOT NULL, y1 REAL NOT NULL, x2 REAL NOT NULL, y2 REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_tespitler_gozlem ON tespitler(gozlem_id);
"""


class GozlemDeposu:
    def __init__(self, yol: Path):
        yol.parent.mkdir(parents=True, exist_ok=True)
        # Uç noktalar iş parçacığı havuzunda çalışır; tek bağlantı paylaşıldığı için erişim kilitle sıralanır.
        # Bağlantı havuzu bu yükte gereksiz karmaşıklık olurdu (KISS).
        self._baglanti = sqlite3.connect(yol, check_same_thread=False)
        self._baglanti.row_factory = sqlite3.Row
        self._baglanti.execute("PRAGMA foreign_keys = ON")
        self._baglanti.executescript(_SEMA)
        self._goc_et()
        self._kilit = threading.Lock()

    def _goc_et(self) -> None:
        """Önceki sürümle oluşturulmuş veritabanına özet sütununu ekler."""
        sutunlar = {s["name"] for s in self._baglanti.execute("PRAGMA table_info(gozlemler)")}
        if "ozet" not in sutunlar:
            self._baglanti.execute("ALTER TABLE gozlemler ADD COLUMN ozet TEXT")
        self._baglanti.execute("CREATE INDEX IF NOT EXISTS ix_gozlemler_ozet ON gozlemler(ozet)")
        self._baglanti.commit()

    def ozetle_bul(self, ozet: str) -> dict | None:
        with self._kilit:
            satir = self._baglanti.execute(
                "SELECT id, dosya FROM gozlemler WHERE ozet = ? ORDER BY id LIMIT 1", (ozet,)
            ).fetchone()
            return None if satir is None else dict(satir)

    def ekle(self, *, ozet: str, cekim_tarihi: str | None, enlem: float | None, boylam: float | None,
             model: str, guven_esigi: float, sure_ms: float, genislik: int, yukseklik: int,
             dosya: str, tespitler: list[Tespit]) -> int:
        with self._kilit, self._baglanti:
            imlec = self._baglanti.execute(
                "INSERT INTO gozlemler (olusturma, cekim_tarihi, enlem, boylam, model, guven_esigi,"
                " sure_ms, genislik, yukseklik, dosya, ozet) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                (datetime.now(timezone.utc).isoformat(timespec="seconds"), cekim_tarihi, enlem, boylam,
                 model, guven_esigi, sure_ms, genislik, yukseklik, dosya, ozet),
            )
            gozlem_id = imlec.lastrowid
            self._tespitleri_yaz(gozlem_id, tespitler)
            return gozlem_id

    def yeniden_analiz(self, gozlem_id: int, *, model: str, guven_esigi: float, sure_ms: float,
                       tespitler: list[Tespit]) -> None:
        """Aynı fotoğraf başka model veya eşikle tekrar analiz edildiğinde kaydı günceller."""
        with self._kilit, self._baglanti:
            self._baglanti.execute(
                "UPDATE gozlemler SET model = ?, guven_esigi = ?, sure_ms = ? WHERE id = ?",
                (model, guven_esigi, sure_ms, gozlem_id),
            )
            self._baglanti.execute("DELETE FROM tespitler WHERE gozlem_id = ?", (gozlem_id,))
            self._tespitleri_yaz(gozlem_id, tespitler)

    def konum_guncelle(self, gozlem_id: int, enlem: float, boylam: float) -> bool:
        """Fotoğrafta GPS yoksa kullanıcının haritada işaretlediği konumu kaydeder."""
        with self._kilit, self._baglanti:
            imlec = self._baglanti.execute(
                "UPDATE gozlemler SET enlem = ?, boylam = ? WHERE id = ?", (enlem, boylam, gozlem_id)
            )
            return imlec.rowcount > 0

    def _tespitleri_yaz(self, gozlem_id: int, tespitler: list[Tespit]) -> None:
        self._baglanti.executemany(
            "INSERT INTO tespitler (gozlem_id, sinif_id, guven, x1, y1, x2, y2) VALUES (?,?,?,?,?,?,?)",
            [(gozlem_id, t.sinif_id, t.guven, t.x1, t.y1, t.x2, t.y2) for t in tespitler],
        )

    def _tespitleri_ekle(self, gozlemler: list[dict]) -> list[dict]:
        if not gozlemler:
            return gozlemler
        idler = [g["id"] for g in gozlemler]
        yer = ",".join("?" * len(idler))
        satirlar = self._baglanti.execute(
            f"SELECT * FROM tespitler WHERE gozlem_id IN ({yer}) ORDER BY guven DESC", idler
        ).fetchall()
        for g in gozlemler:
            g["tespitler"] = [dict(s) for s in satirlar if s["gozlem_id"] == g["id"]]
        return gozlemler

    def son(self, adet: int = 20) -> list[dict]:
        return self.listele(adet=adet)["gozlemler"]

    def listele(self, *, adet: int = 20, atla: int = 0, sinif_id: int | None = None) -> dict:
        """Gözlemleri yeniden eskiye listeler; sinif_id verilirse o türü içerenlerle sınırlar."""
        kosul, parametre = "", ()
        if sinif_id is not None:
            kosul = " WHERE id IN (SELECT gozlem_id FROM tespitler WHERE sinif_id = ?)"
            parametre = (sinif_id,)
        with self._kilit:
            toplam = self._baglanti.execute(f"SELECT COUNT(*) FROM gozlemler{kosul}", parametre).fetchone()[0]
            satirlar = self._baglanti.execute(
                f"SELECT * FROM gozlemler{kosul} ORDER BY id DESC LIMIT ? OFFSET ?", (*parametre, adet, atla)
            ).fetchall()
            return {"toplam": toplam, "gozlemler": self._tespitleri_ekle([dict(s) for s in satirlar])}

    def tumu(self) -> list[dict]:
        """Dışa aktarma için bütün gözlemler (eskiden yeniye)."""
        with self._kilit:
            satirlar = self._baglanti.execute("SELECT * FROM gozlemler ORDER BY id").fetchall()
            return self._tespitleri_ekle([dict(s) for s in satirlar])

    def sil(self, gozlem_id: int) -> str | None:
        """Gözlemi ve tespitlerini siler; silinen kaydın fotoğraf dosyasının adını döndürür."""
        with self._kilit, self._baglanti:
            satir = self._baglanti.execute("SELECT dosya FROM gozlemler WHERE id = ?", (gozlem_id,)).fetchone()
            if satir is None:
                return None
            self._baglanti.execute("DELETE FROM gozlemler WHERE id = ?", (gozlem_id,))
            return satir["dosya"]

    def getir(self, gozlem_id: int) -> dict | None:
        with self._kilit:
            satir = self._baglanti.execute("SELECT * FROM gozlemler WHERE id = ?", (gozlem_id,)).fetchone()
            return None if satir is None else self._tespitleri_ekle([dict(satir)])[0]

    def tur_sayilari(self) -> dict[int, int]:
        with self._kilit:
            return {
                s["sinif_id"]: s["adet"]
                for s in self._baglanti.execute(
                    "SELECT sinif_id, COUNT(*) AS adet FROM tespitler GROUP BY sinif_id"
                )
            }

    def ozet(self, gun: int = 14) -> dict:
        with self._kilit:
            genel = self._baglanti.execute(
                "SELECT COUNT(*) AS gozlem, AVG(sure_ms) AS ort_sure FROM gozlemler"
            ).fetchone()
            tespit = self._baglanti.execute(
                "SELECT COUNT(*) AS adet, COUNT(DISTINCT sinif_id) AS tur, AVG(guven) AS ort_guven FROM tespitler"
            ).fetchone()
            baslangic = (datetime.now(timezone.utc) - timedelta(days=gun - 1)).date()
            gunluk = {
                s["gun"]: s["adet"]
                for s in self._baglanti.execute(
                    "SELECT substr(olusturma, 1, 10) AS gun, COUNT(*) AS adet FROM gozlemler"
                    " WHERE olusturma >= ? GROUP BY gun", (baslangic.isoformat(),)
                )
            }
        seri = [
            {"gun": (baslangic + timedelta(days=i)).isoformat(),
             "adet": gunluk.get((baslangic + timedelta(days=i)).isoformat(), 0)}
            for i in range(gun)
        ]
        return {
            "gozlem_sayisi": genel["gozlem"],
            "tespit_sayisi": tespit["adet"],
            "gorulen_tur_sayisi": tespit["tur"],
            "ort_guven": round(tespit["ort_guven"], 4) if tespit["ort_guven"] is not None else None,
            "ort_sure_ms": round(genel["ort_sure"], 1) if genel["ort_sure"] is not None else None,
            "gunluk": seri,
        }
