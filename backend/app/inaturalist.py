"""
Bir türün nerede görüldüğü: iNaturalist'in araştırma düzeyi gözlemleri.

Veri, iNaturalist'in GBIF'te yayımladığı "iNaturalist Research-grade Observations" veri setinden
GBIF'in ücretsiz, anahtarsız API'siyle okunur. iNaturalist'in kendi API'si "bu tür en çok hangi
ülkede / ilçede" sorusunu (yer bazında gruplama) yanıtlayamaz; GBIF kopyası ise ülke ve GADM
idari birimlerine göre sayım yapabilir. Kopyada yalnızca açık lisanslı gözlemler bulunur
(iNaturalist'teki toplamın yaklaşık %80'i).

Pay = yerdeki türün gözlem sayısı / yerdeki tüm kuş (Aves) gözlemleri. Pay, gözlem yoğunluğuna
göre düzeltilmiş bir göstergedir; ham sayı ise gözlemcinin çok olduğu yerleri (ABD, Birleşik Krallık)
öne çıkarır. Az gözlemli yerlerde pay yanıltıcı olacağından, pay sıralamasına yalnızca en az
ESIK kadar kuş gözlemi olan yerler girer.

Tasarım: GBIF ile ilgili her şey (adres, parametre adları, "facet" biçimindeki yanıtlar) bu sınıfta kalır.
Dışarıya yalnızca bilgi(), dagilim() ve konum() açıktır ve bunlar uygulamanın kendi sözlük yapısını döndürür;
main.py GBIF'in yanıt biçimini bilmez (low coupling).

Hata yönetimi: dış servis bizim denetimimizde değildir. Ağ hatası istisna olarak yayılmaz, None'a çevrilir;
uç nokta 503 ya da "bilinmiyor" yanıtı verir. GBIF'e ulaşılamaması tür tespitini etkilemez.
"""

from __future__ import annotations

import json
import threading
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

GBIF = "https://api.gbif.org/v1/"
INAT_VERI_SETI = "50c9509d-22c7-4a22-a47d-8c48425ef4a7"
KUSLAR = 212                          # GBIF omurgasında Aves
ZAMAN_ASIMI = 15
LISTE_UZUNLUGU = 8
SEHIR_ADAYI = 300                     # pay sıralaması için incelenen en kalabalık yer sayısı
ESIK = {"ulke": 10000, "sehir": 1000}   # pay listesine girmek için en az kuş gözlemi
KONUM_ESIGI = 100                     # konum cümlesi için yerde en az bu kadar kuş gözlemi olsun
BOLGEDE_ESIGI = 50


class INaturalistServisi:
    def __init__(self, dosya: Path):
        veri = json.loads(dosya.read_text(encoding="utf-8"))
        self.kaynak: str = veri["kaynak"]
        self._turler = {t["sinif_id"]: t for t in veri["turler"]}
        self._kilit = threading.Lock()
        self._onbellek: dict[str, object] = {}
        self._havuz = ThreadPoolExecutor(max_workers=6, thread_name_prefix="gbif")

    # ------------------------------------------------------------------ yardımcılar
    def _istek(self, yol: str, parametreler: list[tuple[str, object]] | dict | None = None) -> dict | list | None:
        sorgu = urllib.parse.urlencode(parametreler or {}, doseq=True)
        url = f"{GBIF}{yol}" + (f"?{sorgu}" if sorgu else "")
        # Önbellek (cache-aside): önce belleğe bakılır, yoksa GBIF'e gidilir ve yanıt saklanır.
        # Caching Proxy ile aynı amaç; bütün istekler bu tek metottan geçtiği için ayrı bir vekil sınıf yok.
        # Kilit ağ isteği sırasında tutulmaz, yoksa paralel sorgular birbirini beklerdi.
        with self._kilit:
            if url in self._onbellek:
                return self._onbellek[url]  # type: ignore[return-value]
        istek = urllib.request.Request(url, headers={"User-Agent": "SweetBird/0.3 (egitim projesi)"})
        try:
            with urllib.request.urlopen(istek, timeout=ZAMAN_ASIMI) as yanit:
                veri = json.load(yanit)
        except Exception:
            return None   # ağ hatası önbelleğe alınmaz
        with self._kilit:
            if len(self._onbellek) > 3000:
                self._onbellek.clear()
            self._onbellek[url] = veri
        return veri

    def _ara(self, *, facet: str | None = None, facet_limit: int = 10, **filtre) -> dict | None:
        """occurrence/search, yalnızca iNaturalist veri setinde, kayıt döndürmeden (limit=0)."""
        p: list[tuple[str, object]] = [("datasetKey", INAT_VERI_SETI), ("limit", 0)]
        for anahtar, deger in filtre.items():
            for d in (deger if isinstance(deger, (list, tuple)) else [deger]):
                p.append((anahtar, d))
        if facet:
            p += [("facet", facet), ("facetLimit", facet_limit)]
        return self._istek("occurrence/search", p)  # type: ignore[return-value]

    @staticmethod
    def _yuzler(yanit: dict | None) -> list[tuple[str, int]]:
        if not yanit or not yanit.get("facets"):
            return []
        return [(f["name"], f["count"]) for f in yanit["facets"][0]["counts"]]

    def _iso2(self) -> dict[str, str]:
        """ISO3 → ISO2 (GADM kimlikleri ISO3 ile başlar)."""
        ulkeler = self._istek("enumeration/country") or []
        return {u["iso3"]: u["iso2"] for u in ulkeler if u.get("iso3")}  # type: ignore[union-attr]

    def _gadm(self, gid: str) -> dict:
        v = self._istek(f"geocode/gadm/{urllib.parse.quote(gid)}") or {}
        ust = v.get("higherRegions") or []  # type: ignore[union-attr]
        return {"ad": v.get("name") or gid, "bolge": ust[-1]["name"] if len(ust) > 1 else None}  # type: ignore[union-attr]

    def _kus_sayilari(self, gids: list[str]) -> dict[str, int]:
        """Verilen GADM birimlerindeki toplam kuş gözlemi (100'lük parçalarla, tek seferde)."""
        if not gids:
            return {}
        duzey = gids[0].count(".")
        parcalar = [gids[i:i + 100] for i in range(0, len(gids), 100)]
        sonuclar = self._havuz.map(
            lambda p: self._yuzler(self._ara(taxonKey=KUSLAR, gadmGid=p, facet=f"gadmLevel{duzey}Gid", facet_limit=len(p))),
            parcalar)
        return {k: s for parca in sonuclar for k, s in parca}

    @staticmethod
    def _satir(sayi: int, toplam_kus: int | None) -> dict:
        return {"sayi": sayi, "toplam_kus": toplam_kus,
                "oran": round(sayi / toplam_kus, 5) if toplam_kus else None}

    # ------------------------------------------------------------------ API
    def bilgi(self, sinif_id: int) -> dict | None:
        return self._turler.get(sinif_id)

    def dagilim(self, sinif_id: int) -> dict | None:
        """Türün en çok görüldüğü ülkeler ve şehirler/ilçeler: ham sayıya ve kuş gözlemleri içindeki paya göre."""
        anahtar = self._turler[sinif_id]["gbif_key"]
        tur_ulke, kus_ulke, tur_sehir = self._havuz.map(lambda f: f(), [
            lambda: self._ara(taxonKey=anahtar, facet="country", facet_limit=300),
            lambda: self._ara(taxonKey=KUSLAR, facet="country", facet_limit=300),
            lambda: self._ara(taxonKey=anahtar, facet="gadmLevel2Gid", facet_limit=SEHIR_ADAYI),
        ])
        if tur_ulke is None or kus_ulke is None or tur_sehir is None:
            return None

        kus = dict(self._yuzler(kus_ulke))
        ulkeler = [{"kod": k, **self._satir(s, kus.get(k))} for k, s in self._yuzler(tur_ulke)]
        sehir_sayilari = self._yuzler(tur_sehir)
        kus_sehir = self._kus_sayilari([k for k, _ in sehir_sayilari])
        iso2 = self._iso2()
        sehirler = [{"kod": k, "ulke": iso2.get(k.split(".")[0]), **self._satir(s, kus_sehir.get(k))}
                    for k, s in sehir_sayilari]

        def pay_sirasi(satirlar: list[dict], esik: int) -> list[dict]:
            uygun = [s for s in satirlar if (s["toplam_kus"] or 0) >= esik]
            return sorted(uygun, key=lambda s: -s["oran"])[:LISTE_UZUNLUGU]

        sonuc = {
            "toplam": tur_ulke["count"],
            "ulke_sayisi": len(ulkeler),
            "esik": ESIK,
            "ulkeler": {"sayi": ulkeler[:LISTE_UZUNLUGU], "pay": pay_sirasi(ulkeler, ESIK["ulke"])},
            "sehirler": {"sayi": sehirler[:LISTE_UZUNLUGU], "pay": pay_sirasi(sehirler, ESIK["sehir"])},
        }
        # Yalnızca gösterilecek şehirlerin adları sorulur
        gosterilen = {s["kod"]: s for liste in sonuc["sehirler"].values() for s in liste}
        for kod, adlar in zip(gosterilen, self._havuz.map(self._gadm, list(gosterilen))):
            gosterilen[kod].update(adlar)
        return sonuc

    def _yer_payi(self, anahtar: int, gid: str) -> dict | None:
        """Bir yerdeki tüm kuş gözlemleri, türün sayısı ve kuşlar arasındaki sırası (tek istek)."""
        yanit = self._ara(taxonKey=KUSLAR, gadmGid=gid, facet="speciesKey", facet_limit=3000)
        if yanit is None:
            return None
        turler = self._yuzler(yanit)
        sira = next((i + 1 for i, (k, _) in enumerate(turler) if int(k) == anahtar), None)
        sayi = next((s for k, s in turler if int(k) == anahtar), 0)
        return {**self._satir(sayi, yanit["count"]), "sira": sira, "tur_sayisi": len(turler)}

    def konum(self, sinif_id: int, enlem: float, boylam: float, yaricap_km: int = 50) -> dict:
        """Noktanın düştüğü ilçe/şehir, il/bölge ve ülkede türün payı; çevredeki gözlem sayısı."""
        anahtar = self._turler[sinif_id]["gbif_key"]
        enlem, boylam = round(enlem, 3), round(boylam, 3)

        ters = self._istek("geocode/reverse", {"lat": enlem, "lng": boylam}) or []
        birimler = {}
        for b in ters:  # type: ignore[union-attr]
            if b.get("type") in ("GADM0", "GADM1", "GADM2") and b["type"] not in birimler:
                birimler[b["type"]] = b
        sirali = [(d, birimler[t]) for d, t in (("sehir", "GADM2"), ("bolge", "GADM1"), ("ulke", "GADM0")) if t in birimler]
        iso2 = self._iso2() if sirali else {}

        cevre_is = self._havuz.submit(lambda: self._ara(taxonKey=anahtar, geoDistance=f"{enlem},{boylam},{yaricap_km}km"))
        paylar = list(self._havuz.map(lambda db: self._yer_payi(anahtar, db[1]["id"]), sirali))
        yerler = [{"duzey": d, "kod": b["id"], "ad": b.get("title") or b["id"],
                   "ulke": iso2.get(b["id"].split(".")[0]), **p}
                  for (d, b), p in zip(sirali, paylar) if p is not None]

        cevre = cevre_is.result()
        cevre_kayit = cevre["count"] if cevre is not None else None
        if cevre_kayit is None:
            durum = "bilinmiyor"
        elif cevre_kayit >= BOLGEDE_ESIGI:
            durum = "bolgede"
        elif cevre_kayit > 0:
            durum = "seyrek"
        else:
            durum = "kayit_yok"

        return {
            "sinif_id": sinif_id, "enlem": enlem, "boylam": boylam, "yaricap_km": yaricap_km,
            "yerler": yerler, "esik": KONUM_ESIGI, "cevre_kayit": cevre_kayit, "durum": durum,
        }
