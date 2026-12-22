"""
Yüklenen fotoğrafın hazırlanması.

Fotoğraftaki EXIF bilgisinden çekim tarihi ve GPS konumu okunur, ardından fotoğraf
EXIF'siz olarak yeniden kaydedilir. Böylece kullanıcının ev konumu gibi kişisel
bilgiler sunucuda saklanan dosyaya taşınmaz; yalnızca gözlem kaydında tutulur.

Tasarım: Saklanacak bir durum olmadığı için sınıf değil, fonksiyonlar kullanıldı (KISS). İki servis de
hazirla() fonksiyonunu çağırır; boyutlandırma ve yön düzeltme kuralı tek yerdedir (DRY).
"""

from __future__ import annotations

import io
from dataclasses import dataclass
from datetime import datetime

from PIL import ExifTags, Image, ImageOps

_EXIF_IFD = 0x8769
_GPS_IFD = 0x8825
_TARIH_ETIKETI = 0x9003          # DateTimeOriginal


@dataclass
class HazirFoto:
    goruntu: Image.Image
    cekim_tarihi: str | None
    enlem: float | None
    boylam: float | None


def _dms_ondalik(dms, yon: str) -> float:
    derece, dakika, saniye = (float(x) for x in dms)
    deger = derece + dakika / 60 + saniye / 3600
    return round(-deger if yon in ("S", "W") else deger, 6)


def _exif_oku(goruntu: Image.Image) -> tuple[str | None, float | None, float | None]:
    try:
        exif = goruntu.getexif()
    except Exception:
        return None, None, None

    tarih = None
    ham_tarih = exif.get_ifd(_EXIF_IFD).get(_TARIH_ETIKETI) or exif.get(ExifTags.Base.DateTime)
    if ham_tarih:
        try:
            tarih = datetime.strptime(str(ham_tarih), "%Y:%m:%d %H:%M:%S").isoformat()
        except ValueError:
            pass

    enlem = boylam = None
    gps = exif.get_ifd(_GPS_IFD)
    try:
        if gps.get(2) and gps.get(4):
            enlem = _dms_ondalik(gps[2], gps.get(1, "N"))
            boylam = _dms_ondalik(gps[4], gps.get(3, "E"))
    except (TypeError, ValueError, ZeroDivisionError):
        enlem = boylam = None

    return tarih, enlem, boylam


def hazirla(veri: bytes, azami_kenar: int) -> HazirFoto:
    """Baytları açar, EXIF'ten bilgileri okur, yönü düzeltir ve boyutu sınırlar."""
    goruntu = Image.open(io.BytesIO(veri))
    goruntu.load()
    tarih, enlem, boylam = _exif_oku(goruntu)

    goruntu = ImageOps.exif_transpose(goruntu).convert("RGB")
    goruntu.thumbnail((azami_kenar, azami_kenar))
    return HazirFoto(goruntu=goruntu, cekim_tarihi=tarih, enlem=enlem, boylam=boylam)


def exifsiz_kaydet(goruntu: Image.Image, yol) -> None:
    # exif parametresi verilmediği için kaydedilen JPEG'de EXIF bulunmaz
    goruntu.save(yol, "JPEG", quality=88)
