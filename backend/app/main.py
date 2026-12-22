"""
Sweet Bird API — FastAPI uygulaması.

Sunum katmanının sunucu tarafı. İki sorumluluğu vardır:
  1. Nesneleri kurup birbirine bağlamak (yasam_dongusu).
  2. HTTP'yi iş katmanına çevirmek: isteği doğrula, servisi çağır, sonucu ya da hata kodunu döndür.
Tespit, kayıt ve hesaplama kuralları burada değil servislerdedir (SRP).

İş kuralı içermeyen uç noktalar (listeleme, konum güncelleme) depoyu doğrudan çağırır. Araya sadece çağrıyı
ileten bir servis metodu koymak, iş yapmayan bir katman eklemek olurdu (KISS).

Not: @app.get gibi ifadeler Python dilinin dekoratörleridir, GoF Decorator deseni değildir.
"""

from __future__ import annotations

import csv
import io
from contextlib import asynccontextmanager
from dataclasses import asdict

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from PIL import UnidentifiedImageError
from pydantic import BaseModel, Field

from . import config
from .analiz import AnalizServisi
from .gozlem_deposu import GozlemDeposu
from .inaturalist import INaturalistServisi
from .karsilastirma import KarsilastirmaServisi
from .model_kaydi import ModelKaydi
from .tespit import UltralyticsTespitEdici
from .turler import TurKatalogu


@asynccontextmanager
async def yasam_dongusu(app: FastAPI):
    # Nesnelerin kurulduğu yer (composition root). Dependency Injection burada elle yapılır: hangi somut
    # sınıfın kullanılacağına bu fonksiyon karar verir, servisler hazır nesneyi alır. Ayrı bir DI
    # kütüphanesi bu sayıda nesne için gereksizdir (KISS).
    # Her nesne açılışta bir kez kurulur ve app.state üzerinden paylaşılır; Singleton deseni değildir.
    katalog = TurKatalogu(config.TUR_DOSYASI)
    depo = GozlemDeposu(config.VERITABANI)
    # Ana modeller Tespit sayfası ve Eğitim Laboratuvarı arasında paylaşılır (bellekte tek kopya)
    ana_ediciler = {ad: UltralyticsTespitEdici(yol) for ad, yol in config.MODEL_DOSYALARI.items()}
    # Pay 0, Tespit sayfasının kullandığı ana modelle aynı nesnedir. Düşük bellek modunda pay modelleri
    # kalıcı değildir: sırayla yüklenir ve bırakılır.
    pay_ediciler = {
        mimari: {0: ana_ediciler[mimari],
                 **{pay: UltralyticsTespitEdici(yol, kalici=not config.DUSUK_BELLEK) for pay, yol in yollar.items()}}
        for mimari, yollar in config.PAY_MODELLERI.items()
    }

    app.state.katalog = katalog
    app.state.depo = depo
    app.state.kayit = ModelKaydi(config.METRIK_DOSYASI)
    app.state.inat = INaturalistServisi(config.INAT_DOSYASI)
    app.state.analiz = AnalizServisi(
        katalog=katalog, depo=depo, tespit_ediciler=ana_ediciler,
        yuklemeler=config.YUKLEMELER, azami_kenar=config.AZAMI_KENAR,
    )
    app.state.karsilastirma = KarsilastirmaServisi(
        katalog=katalog, ediciler=pay_ediciler, azami_kenar=config.AZAMI_KENAR,
    )
    yield


app = FastAPI(title="Sweet Bird API", version="0.4.0", lifespan=yasam_dongusu)


def _foto_oku(foto: UploadFile, guven: float) -> bytes:
    """Yüklenen dosyayı ortak kurallarla doğrular ve okur."""
    # DRY: /api/tespit ve /api/karsilastir aynı kuralları kullanır. Ön yüz de denetleyebilir ama güvenlik
    # için asıl denetim sunucudadır. En fazla sınır + 1 bayt okunur: büyük dosya belleğe tümüyle alınmaz.
    if not 0.05 <= guven <= 0.95:
        raise HTTPException(400, "Güven eşiği 0,05 ile 0,95 arasında olmalıdır.")
    if foto.content_type and not foto.content_type.startswith("image/"):
        raise HTTPException(415, "Yalnızca görüntü dosyaları kabul edilir.")
    veri = foto.file.read(config.AZAMI_DOSYA_BOYUTU + 1)
    if len(veri) > config.AZAMI_DOSYA_BOYUTU:
        raise HTTPException(413, "Dosya en fazla 10 MB olabilir.")
    return veri


@app.get("/api/saglik")
def saglik():
    return {"durum": "ok"}


@app.get("/api/turler")
def turler():
    sayilar = app.state.depo.tur_sayilari()
    inat: INaturalistServisi = app.state.inat
    return [
        {**asdict(t), "tespit_sayisi": sayilar.get(t.sinif_id, 0), "inat": inat.bilgi(t.sinif_id)}
        for t in app.state.katalog.listele()
    ]


@app.get("/api/turler/{sinif_id}/dagilim")
def tur_dagilimi(sinif_id: int):
    """Türün en çok görüldüğü ülkeler ve şehirler/ilçeler: gözlem sayısına ve kuş gözlemleri içindeki paya göre."""
    if app.state.katalog.getir(sinif_id) is None:
        raise HTTPException(404, "Tür bulunamadı.")
    sonuc = app.state.inat.dagilim(sinif_id)
    if sonuc is None:
        raise HTTPException(503, "Gözlem verisine şu an ulaşılamıyor (GBIF / iNaturalist).")
    return sonuc


@app.get("/api/turler/{sinif_id}/bolge")
def tur_bolgesi(
    sinif_id: int,
    enlem: float = Query(..., ge=-90, le=90),
    boylam: float = Query(..., ge=-180, le=180),
    yaricap_km: int = Query(50, ge=5, le=500),
):
    """Noktanın düştüğü ilçe/şehir, il/bölge ve ülkede türün payı; çevredeki iNaturalist gözlem sayısı."""
    if app.state.katalog.getir(sinif_id) is None:
        raise HTTPException(404, "Tür bulunamadı.")
    return app.state.inat.konum(sinif_id, enlem, boylam, yaricap_km)


@app.get("/api/modeller")
def modeller():
    kayit: ModelKaydi = app.state.kayit
    return {
        "varsayilan": config.VARSAYILAN_MODEL,
        "tespit_modelleri": list(config.MODEL_DOSYALARI),
        "modeller": kayit.ozetler(),
        "pay_deneyi": kayit.pay_deneyi(),
    }


@app.get("/api/modeller/{model_id}/egri")
def model_egrisi(model_id: str):
    egri = app.state.kayit.egri(model_id)
    if egri is None:
        raise HTTPException(404, "Model bulunamadı.")
    return egri


@app.get("/api/ozet")
def ozet():
    """Genel Bakış sayfasının tek seferde ihtiyaç duyduğu veriler."""
    kayit: ModelKaydi = app.state.kayit
    analiz: AnalizServisi = app.state.analiz
    return {
        "tur_sayisi": len(app.state.katalog),
        "ana_model": kayit.ana_model(config.VARSAYILAN_MODEL),
        "pay_deneyi": kayit.pay_deneyi(),
        "gozlemler": app.state.depo.ozet(),
        "son_gozlemler": [analiz.gozlem_dto(g) for g in app.state.depo.son(40)],
    }


@app.post("/api/tespit")
def tespit(
    foto: UploadFile = File(...),
    model: str = Form(config.VARSAYILAN_MODEL),
    guven: float = Form(0.25),
):
    analiz: AnalizServisi = app.state.analiz
    if model not in analiz.modeller:
        raise HTTPException(400, f"Geçersiz model. Seçenekler: {', '.join(analiz.modeller)}")
    veri = _foto_oku(foto, guven)
    try:
        return analiz.analiz_et(veri, model, guven)
    except UnidentifiedImageError:
        raise HTTPException(415, "Dosya bir görüntü olarak açılamadı.")


@app.post("/api/karsilastir")
def karsilastir(
    foto: UploadFile = File(...),
    mimari: str = Form(config.VARSAYILAN_MODEL),
    guven: float = Form(0.25),
):
    """Aynı fotoğrafı ana model ve dört pay modeliyle çalıştırır. Sonuç kaydedilmez."""
    servis: KarsilastirmaServisi = app.state.karsilastirma
    if mimari not in servis.mimariler:
        raise HTTPException(400, f"Geçersiz mimari. Seçenekler: {', '.join(servis.mimariler)}")
    veri = _foto_oku(foto, guven)
    try:
        return servis.karsilastir(veri, mimari, guven)
    except UnidentifiedImageError:
        raise HTTPException(415, "Dosya bir görüntü olarak açılamadı.")


@app.get("/api/gozlemler")
def gozlemler(adet: int = Query(20, ge=1, le=100)):
    analiz: AnalizServisi = app.state.analiz
    return [analiz.gozlem_dto(g) for g in app.state.depo.son(adet)]


@app.get("/api/gozlem-defteri")
def gozlem_defteri(
    adet: int = Query(24, ge=1, le=100),
    atla: int = Query(0, ge=0),
    sinif_id: int | None = Query(None, ge=0, description="Yalnızca bu türü içeren gözlemler"),
):
    """Gözlem defteri: sayfalı liste ve filtreye uyan toplam gözlem sayısı."""
    if sinif_id is not None and app.state.katalog.getir(sinif_id) is None:
        raise HTTPException(404, "Tür bulunamadı.")
    analiz: AnalizServisi = app.state.analiz
    sonuc = app.state.depo.listele(adet=adet, atla=atla, sinif_id=sinif_id)
    return {"toplam": sonuc["toplam"], "gozlemler": [analiz.gozlem_dto(g) for g in sonuc["gozlemler"]]}


@app.get("/api/gozlemler.csv")
def gozlemler_csv():
    """Gözlemleri iNaturalist CSV içe aktarma biçiminde indirir (Excel için UTF-8 BOM'lu)."""
    tampon = io.StringIO()
    csv.writer(tampon).writerows(app.state.analiz.csv_satirlari())
    return Response(
        content="\ufeff" + tampon.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="sweetbird_gozlemler.csv"'},
    )


@app.delete("/api/gozlemler/{gozlem_id}", status_code=204)
def gozlem_sil(gozlem_id: int):
    """Gözlemi, tespitlerini ve saklanan fotoğrafını kalıcı olarak siler."""
    if not app.state.analiz.sil(gozlem_id):
        raise HTTPException(404, "Gözlem bulunamadı.")
    return Response(status_code=204)


class KonumGovdesi(BaseModel):
    enlem: float = Field(..., ge=-90, le=90)
    boylam: float = Field(..., ge=-180, le=180)


@app.patch("/api/gozlemler/{gozlem_id}/konum")
def gozlem_konumu(gozlem_id: int, govde: KonumGovdesi):
    """Fotoğrafta GPS yoksa haritada işaretlenen konumu gözleme kaydeder."""
    if not app.state.depo.konum_guncelle(gozlem_id, govde.enlem, govde.boylam):
        raise HTTPException(404, "Gözlem bulunamadı.")
    return app.state.analiz.gozlem_dto(app.state.depo.getir(gozlem_id))


@app.get("/api/gozlemler/{gozlem_id}/foto")
def gozlem_fotosu(gozlem_id: int):
    gozlem = app.state.depo.getir(gozlem_id)
    if gozlem is None:
        raise HTTPException(404, "Gözlem bulunamadı.")
    yol = app.state.analiz.foto_yolu(gozlem)
    if not yol.exists():
        raise HTTPException(404, "Fotoğraf bulunamadı.")
    return FileResponse(yol, media_type="image/jpeg")


# Canlı ortamda derlenmiş ön yüz de bu uygulamadan sunulur (aynı kaynak, ek CORS ayarı gerekmez).
# En sona eklenir: /api ve /docs yolları önce eşleşir.
if config.ON_YUZ.is_dir():
    app.mount("/", StaticFiles(directory=config.ON_YUZ, html=True), name="on_yuz")
