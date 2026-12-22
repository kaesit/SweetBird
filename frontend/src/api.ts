/**
 * Backend (FastAPI) ile konuşan tipler ve yardımcılar.
 *
 * İstemci-sunucu sınırının ön yüzdeki tarafıdır: /api adresleri, HTTP metotları ve form alanı adları burada
 * toplanır. Bileşenler veri için fetch değil api.tespit(...), api.turler() gibi metotlar çağırır; bir uç nokta
 * değişirse önce bu dosya düzeltilir (low coupling, DRY). İstisna, uç noktaları canlı deneten doküman sayfasıdır.
 *
 * Aşağıdaki arayüzler sunucunun döndürdüğü JSON'un sözleşmesidir. TypeScript bunları yalnızca derleme
 * sırasında denetler; çalışma anında gelen veriyi doğrulamaz, asıl doğrulama sunucudadır.
 */

export interface Tur {
  sinif_id: number
  bilimsel_ad: string
  turkce_ad: string
  ingilizce_ad: string
  tespit_sayisi?: number
  inat?: TurINat | null
}

/** iNaturalist kimliği, araştırma düzeyi gözlem sayısı ve serbest lisanslı fotoğraf */
export interface TurINat {
  inat_id: number
  inat_ad: string
  /** Aynı türün GBIF kimliği: sayımlar GBIF'teki iNaturalist veri setinden yapılır */
  gbif_key: number
  /** iNaturalist'teki araştırma düzeyi gözlem sayısı (dünya) */
  dunya: number
  foto: { url: string; lisans: string; atif: string }
}

/** Bir yerde türün payı: yerdeki kuş gözlemlerinin yüzde kaçı bu tür */
export interface YerPayi {
  sayi: number
  toplam_kus: number | null
  oran: number | null
}

export interface YerSatiri extends YerPayi {
  /** Ülke için ISO2 (ör. "IT"), şehir/ilçe için GADM kimliği (ör. "ITA.5.4_1") */
  kod: string
  /** Şehir/ilçe satırlarında: ad, üst bölge ve ülkenin ISO2 kodu */
  ad?: string
  bolge?: string | null
  ulke?: string | null
}

export interface TurDagilimVerisi {
  toplam: number
  ulke_sayisi: number
  esik: { ulke: number; sehir: number }
  ulkeler: { sayi: YerSatiri[]; pay: YerSatiri[] }
  sehirler: { sayi: YerSatiri[]; pay: YerSatiri[] }
}

export type BolgeDurumu = 'bolgede' | 'seyrek' | 'kayit_yok' | 'bilinmiyor'

export interface KonumYeri extends YerPayi {
  duzey: 'sehir' | 'bolge' | 'ulke'
  kod: string
  ad: string
  ulke: string | null
  sira: number | null
  tur_sayisi: number
}

export interface KonumSonucu {
  sinif_id: number
  enlem: number
  boylam: number
  yaricap_km: number
  /** En dar birimden (ilçe/şehir) en genişe (ülke) */
  yerler: KonumYeri[]
  /** Pay cümlesi için yerde olması gereken en az kuş gözlemi */
  esik: number
  cevre_kayit: number | null
  durum: BolgeDurumu
}

export interface KarsilastirmaSatiri {
  model_id: string
  pay: number
  sure_ms: number
  tespit_sayisi: number
  en_iyi: TespitSonucu | null
  alan_orani: number | null
  iou: number | null
  ayni_tur: boolean | null
}

export interface Karsilastirma {
  mimari: string
  guven_esigi: number
  genislik: number
  yukseklik: number
  sonuclar: KarsilastirmaSatiri[]
}

export interface Metrikler {
  precision: number
  recall: number
  map50: number
  map50_95: number
  val_box_loss: number
}

export interface Egri {
  map50: number[]
  map50_95: number[]
  precision: number[]
  recall: number[]
  val_box_loss: number[]
}

export interface ModelOzet {
  id: string
  mimari: string
  pay: number
  ana_model: boolean
  dosya: string
  egitim_tarihi: string
  epoch: number
  goruntu_boyutu: number
  metrikler: Metrikler
}

export interface PayNoktasi {
  id: string
  pay: number
  map50: number
  map50_95: number
}

export type PayDeneyi = Record<string, PayNoktasi[]>

export interface TespitSonucu {
  sinif_id: number
  guven: number
  x1: number
  y1: number
  x2: number
  y2: number
  tur: Tur
}

export interface Gozlem {
  id: number
  olusturma: string
  cekim_tarihi: string | null
  enlem: number | null
  boylam: number | null
  model: string
  guven_esigi: number
  sure_ms: number
  genislik: number
  yukseklik: number
  foto_url: string
  tespitler: TespitSonucu[]
  /** Yalnızca POST /api/tespit yanıtında: fotoğraf daha önce analiz edildiyse true */
  yeniden_analiz?: boolean
}

export interface GozlemOzeti {
  gozlem_sayisi: number
  tespit_sayisi: number
  gorulen_tur_sayisi: number
  ort_guven: number | null
  ort_sure_ms: number | null
  gunluk: { gun: string; adet: number }[]
}

export interface Ozet {
  tur_sayisi: number
  ana_model: ModelOzet & { egri: Egri }
  pay_deneyi: PayDeneyi
  gozlemler: GozlemOzeti
  son_gozlemler: Gozlem[]
}

export interface ModellerYaniti {
  varsayilan: string
  tespit_modelleri: string[]
  modeller: ModelOzet[]
  pay_deneyi: PayDeneyi
}

/** Bütün yanıtların geçtiği ortak yol (DRY): sunucunun Türkçe hata metnini (detail) istisnaya çevirir,
 *  bileşenler HTTP durum koduyla uğraşmaz. */
async function yanitiOku<T>(yanit: Response): Promise<T> {
  if (!yanit.ok) {
    let mesaj = `İstek başarısız (${yanit.status})`
    try {
      const govde = await yanit.json()
      if (typeof govde?.detail === 'string') mesaj = govde.detail
    } catch {
      /* gövde JSON değil */
    }
    throw new Error(mesaj)
  }
  return yanit.json() as Promise<T>
}

export const api = {
  ozet: () => fetch('/api/ozet').then(yanitiOku<Ozet>),
  turler: () => fetch('/api/turler').then(yanitiOku<Tur[]>),
  modeller: () => fetch('/api/modeller').then(yanitiOku<ModellerYaniti>),
  egri: (modelId: string) =>
    fetch(`/api/modeller/${encodeURIComponent(modelId)}/egri`).then(yanitiOku<Egri & { id: string }>),
  gozlemler: (adet = 30) => fetch(`/api/gozlemler?adet=${adet}`).then(yanitiOku<Gozlem[]>),
  defter: (adet: number, atla: number, sinifId: number | null) =>
    fetch(`/api/gozlem-defteri?adet=${adet}&atla=${atla}${sinifId === null ? '' : `&sinif_id=${sinifId}`}`)
      .then(yanitiOku<{ toplam: number; gozlemler: Gozlem[] }>),
  gozlemSil: async (gozlemId: number) => {
    const yanit = await fetch(`/api/gozlemler/${gozlemId}`, { method: 'DELETE' })
    if (!yanit.ok) await yanitiOku<never>(yanit)
  },
  tespit: (foto: File, model: string, guven: number) => {
    const form = new FormData()
    form.append('foto', foto)
    form.append('model', model)
    form.append('guven', String(guven))
    return fetch('/api/tespit', { method: 'POST', body: form }).then(yanitiOku<Gozlem>)
  },
  karsilastir: (foto: File, mimari: string, guven: number) => {
    const form = new FormData()
    form.append('foto', foto)
    form.append('mimari', mimari)
    form.append('guven', String(guven))
    return fetch('/api/karsilastir', { method: 'POST', body: form }).then(yanitiOku<Karsilastirma>)
  },
  bolge: (sinifId: number, enlem: number, boylam: number) =>
    fetch(`/api/turler/${sinifId}/bolge?enlem=${enlem}&boylam=${boylam}`).then(yanitiOku<KonumSonucu>),
  dagilim: (sinifId: number) => fetch(`/api/turler/${sinifId}/dagilim`).then(yanitiOku<TurDagilimVerisi>),
  konumKaydet: (gozlemId: number, enlem: number, boylam: number) =>
    fetch(`/api/gozlemler/${gozlemId}/konum`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enlem, boylam }),
    }).then(yanitiOku<Gozlem>),
}
