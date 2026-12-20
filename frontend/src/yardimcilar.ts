import { useCallback, useEffect, useState } from 'react'

/** 0,8473 → "84,7" */
export function yuzde(deger: number | null | undefined, basamak = 1): string {
  if (deger == null) return '—'
  return (deger * 100).toLocaleString('tr-TR', { minimumFractionDigits: basamak, maximumFractionDigits: basamak })
}

export function sayi(deger: number | null | undefined, basamak = 0): string {
  if (deger == null) return '—'
  return deger.toLocaleString('tr-TR', { minimumFractionDigits: basamak, maximumFractionDigits: basamak })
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

/** Bir API çağrısını yükleniyor / hata / veri durumlarıyla sarar. */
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
