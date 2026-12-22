import { useCallback, useEffect, useState } from 'react'

/** Oranı yüzdeye çevirip ekranda gösterildiği gibi yuvarlar: 0,8525 → 85,3 (basamak = 1). */
export function yuzdeYuvarla(deger: number, basamak = 1): number {
  const carpan = 10 ** basamak
  return Math.round(+(deger * 100 * carpan).toFixed(6)) / carpan
}

/** İki oran arasındaki fark (yüzde puan), ekranda görünen yuvarlanmış değerlerden: 85,3 − 84,7 = 0,6.
 *  Ham değerlerden hesaplansaydı (85,25 − 84,73 = 0,52 → "0,5") kullanıcı gördüğü sayılarla çelişen bir fark okurdu. */
export function puanFarki(a: number, b: number, basamak = 1): number {
  return yuzdeYuvarla(yuzdeYuvarla(a, basamak) / 100 - yuzdeYuvarla(b, basamak) / 100, basamak)
}

/** 0,8473 → "84,7" */
export function yuzde(deger: number | null | undefined, basamak = 1): string {
  if (deger == null) return '—'
  return (deger * 100).toLocaleString('tr-TR', { minimumFractionDigits: basamak, maximumFractionDigits: basamak })
}

export function sayi(deger: number | null | undefined, basamak = 0): string {
  if (deger == null) return '—'
  return deger.toLocaleString('tr-TR', { minimumFractionDigits: basamak, maximumFractionDigits: basamak })
}

/** İşaretli fark: +4,4 / −4,4 / 0,0. Eksi için tire değil eksi işareti (−) kullanılır, payEtiketi ile aynı. */
export function isaretli(deger: number, basamak = 1): string {
  const metin = sayi(Math.abs(deger), basamak)
  if (Number(metin.replace(',', '.')) === 0) return metin
  return `${deger > 0 ? '+' : '−'}${metin}`
}

/** İşaretli yüzde, Türkçe yazımla (% başta): +%10,9 / −%9,3. Değer zaten yüzde cinsindendir (10,9 → "+%10,9"). */
export function isaretliYuzde(deger: number, basamak = 1): string {
  const metin = isaretli(deger, basamak)
  return /^[+−]/.test(metin) ? `${metin[0]}%${metin.slice(1)}` : `%${metin}`
}

export function modelAdi(mimari: string): string {
  return mimari === 'yolov10n' ? 'YOLOv10n' : mimari === 'yolov8n' ? 'YOLOv8n' : mimari
}

export function payEtiketi(pay: number): string {
  return pay === 0 ? 'm000' : `${pay > 0 ? '+' : '−'}%${Math.abs(pay)}`
}

export function gecenSure(iso: string): string {
  const fark = (Date.now() - new Date(iso).getTime()) / 1000
  if (fark < 60) return 'az önce'
  if (fark < 3600) return `${Math.floor(fark / 60)} dk önce`
  if (fark < 86400) return `${Math.floor(fark / 3600)} sa önce`
  return `${Math.floor(fark / 86400)} gün önce`
}

/** Bir API çağrısını yükleniyor / hata / veri durumlarıyla sarar.
 *  Aynı üç durumu her sayfada yeniden yazmamak için ortak bir hook'tur (DRY). Hangi çağrının yapılacağını
 *  bilmez, parametre olarak alır; bu yüzden bütün uç noktalarla kullanılabilir. */
export function useVeri<T>(getir: () => Promise<T>, bagimliliklar: unknown[] = []) {
  const [veri, setVeri] = useState<T | null>(null)
  const [hata, setHata] = useState<string | null>(null)
  const [yukleniyor, setYukleniyor] = useState(true)

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const yenile = useCallback(() => {
    setYukleniyor(true)
    getir()
      .then((v) => {
        setVeri(v)
        setHata(null)
      })
      .catch((e: Error) => setHata(e.message))
      .finally(() => setYukleniyor(false))
  }, bagimliliklar)

  useEffect(yenile, [yenile])
  return { veri, hata, yukleniyor, yenile }
}

export const DUSUK_GUVEN = 0.5
