/**
 * Kendi çizdiğimiz gözlem ısı haritası (Leaflet GridLayer).
 *
 * Neden hazır PNG karolar değil? iNaturalist ve GBIF'in hazır ısı/nokta karoları renk ölçeğini her
 * karoda ayrı kurar ya da az kayıtlı yerleri de belirgin çizer; küçük bir adadaki birkaç gözlem,
 * binlerce gözlemli bir şehirle aynı parlaklıkta görünebilir. Burada GBIF'ten her hücrenin gerçek
 * sayısını (vektör karo, küçük kare hücreler) alıp her hücreyi Gauss çekirdeğiyle toplar, sonra piksel
 * piksel tek bir ölçekle boyarız. CSS bulanıklığı yoktur; çizim ekranın gerçek piksel yoğunluğundadır:
 *
 *  - yoğunluk: hücredeki gözlem sayısı, log ölçek. Ölçeğin tepesi (kırmızı), o an görünen
 *    alandaki hücrelerin 99. yüzdeliği; yani kırmızı = görünen alandaki en yoğun yerler.
 *  - pay: hücredeki kuş gözlemlerinin yüzde kaçı bu tür. Gözlemci yoğunluğunu ortadan kaldırır.
 *    Az gözlemli hücrede oran çok oynak olur (3 kuş gözleminin 2'si güvercinse %67). Bu yüzden
 *    ampirik Bayes büzmesi kullanılır: pay = (tür + ALFA·p0) / (kuş + ALFA); p0 görünen alanın ortalama
 *    payı. Çok gözlemli hücrede bu, ham orana eşittir; az gözlemlide ortalamaya çekilir.
 *    En az ASGARI_KUS kuş gözlemi olmayan hücreler hiç çizilmez.
 *
 * Veri: iNaturalist araştırma düzeyi gözlemleri (GBIF'teki iNaturalist veri seti).
 *
 * TEMPLATE METHOD: Karoların ne zaman isteneceği, nereye yerleşeceği ve ne zaman kaldırılacağı Leaflet'in
 * GridLayer sınıfında tanımlıdır (AbstractClass). Biz yalnızca değişen adımı, createTile'ı yazarız
 * (ConcreteClass); kaydırma ve yakınlaştırma akışını yeniden yazmayız.
 *
 * Sorumluluk ayrımı: bu dosya React'i bilmez. Ölçek değişince kurucuya verilen işlevi çağırır; lejantı
 * çizmek TurHaritasi bileşeninin işidir.
 */
import L from 'leaflet'
import { VectorTile } from '@mapbox/vector-tile'
import Pbf from 'pbf'

export type IsiModu = 'yogunluk' | 'pay'
export interface Olcek { mod: IsiModu; ust: number; hucre: number }

const INAT_VERI_SETI = '50c9509d-22c7-4a22-a47d-8c48425ef4a7'
const KUSLAR = 212
// GBIF kare hücre boyu (4096 birimlik vektör karoda): 32 → ekranda 2 px, 64 → 4 px.
// Her hücre, çekirdek yarıçapı kadar yumuşak bir "leke" olarak toplanır (çekirdek yoğunluk kestirimi).
const KARE: Record<IsiModu, number> = { yogunluk: 32, pay: 64 }
const YARICAP: Record<IsiModu, number> = { yogunluk: 7, pay: 11 }   // çekirdek yarıçapı, CSS pikseli
export const ASGARI_KUS = 25
export const ALFA = 100           // büzme gücü: hücreye eklenen 'sanal' kuş gözlemi
const YOKLUK_ESIGI = 100          // tür hiç yoksa gri çizmek için gereken kuş gözlemi

interface Hucre { x: number; y: number; b: number; n: number }   // ekran pikselinde sol-üst, boy, sayı
type Karo = Map<string, Hucre>

/* ------------------------------------------------------------------ veri */
// Önbellekte sonuç değil Promise saklanır: aynı karo yanıt gelmeden ikinci kez istenirse yeni istek açılmaz.
const onbellek = new Map<string, Promise<Karo>>()

function karoGetir(taksonKey: number, kare: number, z: number, x: number, y: number): Promise<Karo> {
  const anahtar = `${taksonKey}/${kare}/${z}/${x}/${y}`
  let is = onbellek.get(anahtar)
  if (!is) {
    const url = `https://api.gbif.org/v2/map/occurrence/adhoc/${z}/${x}/${y}.mvt?srs=EPSG:3857` +
      `&taxonKey=${taksonKey}&datasetKey=${INAT_VERI_SETI}&bin=square&squareSize=${kare}`
    is = fetch(url)
      .then((r) => { if (!r.ok) throw new Error(`GBIF ${r.status}`); return r.arrayBuffer() })
      .then((tampon) => {
        const karo: Karo = new Map()
        const vt = new VectorTile(new Pbf(tampon))
        const katman = vt.layers.occurrence ?? Object.values(vt.layers)[0]
        if (!katman) return karo
        for (let i = 0; i < katman.length; i++) {
          const f = katman.feature(i)
          const halka = f.loadGeometry()[0]
          if (!halka?.length) continue
          const olcek = 256 / f.extent
          let x0 = Infinity, y0 = Infinity, x1 = -Infinity
          for (const p of halka) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x) }
          const h: Hucre = { x: x0 * olcek, y: y0 * olcek, b: (x1 - x0) * olcek, n: Number(f.properties.total) || 0 }
          // Karonun tampon bölgesindeki hücreler komşu karoya aittir; her hücre tek bir karoda tutulur
          if (h.x < -0.01 || h.y < -0.01 || h.x >= 255.99 || h.y >= 255.99) continue
          karo.set(`${Math.round(h.x)}:${Math.round(h.y)}`, h)
        }
        return karo
      })
      .catch((e) => { onbellek.delete(anahtar); throw e })   // hata önbelleğe alınmaz
    if (onbellek.size > 1500) onbellek.clear()
    onbellek.set(anahtar, is)
  }
  return is
}

/* ------------------------------------------------------------------ renk */
// Mavi → camgöbeği → yeşil → sarı → turuncu → kırmızı
const DURAKLAR: [number, [number, number, number]][] = [
  [0, [49, 54, 149]], [0.2, [69, 117, 180]], [0.4, [116, 173, 209]], [0.55, [171, 221, 164]],
  [0.7, [254, 224, 139]], [0.85, [244, 109, 67]], [1, [215, 25, 28]],
]
export const RENK_GECISI = `linear-gradient(90deg, ${DURAKLAR.map(([t, [r, g, b]]) => `rgb(${r},${g},${b}) ${t * 100}%`).join(', ')})`

// 256 basamaklı hazır palet: t → [r, g, b]
const PALET = (() => {
  const p = new Uint8ClampedArray(256 * 3)
  for (let i = 0; i < 256; i++) {
    const t = i / 255
    let j = 1
    while (j < DURAKLAR.length - 1 && DURAKLAR[j][0] < t) j++
    const [t0, a] = DURAKLAR[j - 1], [t1, b] = DURAKLAR[j]
    const k = (t - t0) / (t1 - t0 || 1)
    for (let c = 0; c < 3; c++) p[i * 3 + c] = a[c] + (b[c] - a[c]) * k
  }
  return p
})()

function yuzdelik(degerler: number[], p: number) {
  if (!degerler.length) return 0
  const s = [...degerler].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]
}

/** Tepe değeri 1 olan Gauss çekirdeği (yarıçap r cihaz pikseli, σ = r/2.5). */
function cekirdek(r: number) {
  const boy = r * 2 + 1
  const k = new Float32Array(boy * boy)
  const sigma2 = 2 * (r / 2.5) ** 2
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const d2 = x * x + y * y
    k[(y + r) * boy + x + r] = d2 > r * r ? 0 : Math.exp(-d2 / sigma2)
  }
  return k
}

/** Bir hücrenin değerini çekirdekle ızgaraya ekler (ızgara: boy × boy cihaz pikseli). */
function lekele(izgara: Float32Array, boy: number, k: Float32Array, r: number, cx: number, cy: number, deger: number) {
  const kb = r * 2 + 1
  const x0 = Math.round(cx) - r, y0 = Math.round(cy) - r
  for (let ky = 0; ky < kb; ky++) {
    const y = y0 + ky
    if (y < 0 || y >= boy) continue
    const satir = y * boy, ksatir = ky * kb
    for (let kx = 0; kx < kb; kx++) {
      const x = x0 + kx
      if (x < 0 || x >= boy) continue
      const w = k[ksatir + kx]
      if (w) izgara[satir + x] += deger * w
    }
  }
}

const yumusak = (v: number, a: number, b: number) => Math.min(1, Math.max(0, (v - a) / (b - a)))

/* ------------------------------------------------------------------ katman */
interface KaroDurumu { tuval: HTMLCanvasElement; x: number; y: number; z: number; tur: Karo; kus?: Karo }

export class GozlemKatmani extends L.GridLayer {
  private karolar = new Map<string, KaroDurumu>()
  private ust = 0
  private p0 = 0
  private cizimIstegi = 0
  private taksonKey: number
  private mod: IsiModu
  private olcekDegisti: (o: Olcek | null) => void
  private olcek = Math.min(2, Math.max(1, Math.round((window.devicePixelRatio || 1) * 4) / 4))

  constructor(taksonKey: number, mod: IsiModu, olcekDegisti: (o: Olcek | null) => void) {
    super({ tileSize: 256, zIndex: 5, updateWhenZooming: false, keepBuffer: 1 })
    this.taksonKey = taksonKey
    this.mod = mod
    this.olcekDegisti = olcekDegisti
    this.on('tileunload', (e) => {
      const c = (e as L.TileEvent).coords
      this.karolar.delete(`${c.x}:${c.y}:${c.z}`)
    })
  }

  onRemove(harita: L.Map): this {
    cancelAnimationFrame(this.cizimIstegi)
    this.olcekDegisti = () => {}      // kaldırılmış katman artık lejantı değiştirmesin
    return super.onRemove(harita)
  }

  createTile(koordinat: L.Coords, bitti: L.DoneCallback): HTMLElement {
    const tuval = document.createElement('canvas')
    tuval.width = tuval.height = Math.round(256 * this.olcek)   // CSS boyu Leaflet'te 256 px kalır
    const n = 2 ** koordinat.z
    const x = ((koordinat.x % n) + n) % n
    if (koordinat.y < 0 || koordinat.y >= n) { queueMicrotask(() => bitti(undefined, tuval)); return tuval }

    const kare = KARE[this.mod]
    const isler = [karoGetir(this.taksonKey, kare, koordinat.z, x, koordinat.y)]
    if (this.mod === 'pay') isler.push(karoGetir(KUSLAR, kare, koordinat.z, x, koordinat.y))
    Promise.all(isler)
      .then(([tur, kus]) => {
        this.karolar.set(`${koordinat.x}:${koordinat.y}:${koordinat.z}`, { tuval, x: koordinat.x, y: koordinat.y, z: koordinat.z, tur, kus })
        this.olcegiYenile()
        bitti(undefined, tuval)
      })
      .catch((e) => bitti(e, tuval))
    return tuval
  }

  /** Görünen karolardaki değerlerden ortak ölçeği bulur ve tüm karoları yeniden boyar. */
  private olcegiYenile() {
    cancelAnimationFrame(this.cizimIstegi)
    this.cizimIstegi = requestAnimationFrame(() => {
      const degerler: number[] = []
      if (this.mod === 'yogunluk') {
        for (const k of this.karolar.values()) for (const h of k.tur.values()) degerler.push(h.n)
      } else {
        let tur = 0, kus = 0
        for (const k of this.karolar.values()) for (const [a, h] of k.kus ?? []) {
          if (h.n >= ASGARI_KUS) { tur += k.tur.get(a)?.n ?? 0; kus += h.n }
        }
        this.p0 = kus ? tur / kus : 0
        for (const k of this.karolar.values()) for (const [a, h] of k.kus ?? []) {
          if (h.n >= ASGARI_KUS) degerler.push(this.pay(k.tur.get(a)?.n ?? 0, h.n))
        }
      }
      // Yoğunlukta komşu hücreler üst üste toplandığından tepe, tek hücre değerinin biraz üstüne çıkar
      const ust = this.mod === 'yogunluk'
        ? Math.max(yuzdelik(degerler, 0.99) * 1.5, 10)
        : Math.max(yuzdelik(degerler, 0.98), this.p0 * 2, 0.005)
      this.ust = ust
      for (const k of this.karolar.values()) this.ciz(k)
      this.olcekDegisti(degerler.length ? { mod: this.mod, ust, hucre: (KARE[this.mod] / 4096) * 256 } : null)
    })
  }

  /** Büzülmüş pay: az gözlemli yerleri görünen alanın ortalamasına (p0) çeker. */
  private pay(tur: number, kus: number) {
    return (tur + ALFA * this.p0) / (kus + ALFA)
  }

  private ciz(karo: KaroDurumu) {
    const s = this.olcek
    const boy = karo.tuval.width
    const r = Math.round(YARICAP[this.mod] * s)
    const k = cekirdek(r)
    const tur = new Float32Array(boy * boy)
    const kus = this.mod === 'pay' ? new Float32Array(boy * boy) : null
    const serit = YARICAP[this.mod]   // CSS pikseli: komşu karodan çekirdeğin ulaştığı şerit

    // Kendi ve komşu karoların hücreleri (komşulardan yalnızca kenara çekirdek kadar yakın olanlar):
    // böylece karo kenarlarında dikiş kalmaz.
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const komsu = dx === 0 && dy === 0 ? karo : this.karolar.get(`${karo.x + dx}:${karo.y + dy}:${karo.z}`)
        if (!komsu) continue
        const ox = dx * 256, oy = dy * 256
        const ekle = (h: Hucre, izgara: Float32Array) => {
          const cx = h.x + h.b / 2 + ox, cy = h.y + h.b / 2 + oy
          if (cx < -serit || cy < -serit || cx > 256 + serit || cy > 256 + serit) return
          lekele(izgara, boy, k, r, cx * s, cy * s, h.n)
        }
        for (const h of komsu.tur.values()) ekle(h, tur)
        if (kus && komsu.kus) for (const h of komsu.kus.values()) ekle(h, kus)
      }
    }

    const c = karo.tuval.getContext('2d')!
    const resim = c.createImageData(boy, boy)
    const px = resim.data
    const logUst = Math.log1p(this.ust)
    for (let i = 0; i < tur.length; i++) {
      let t: number, alfa: number
      if (!kus) {
        const v = tur[i]
        if (v < 0.12) continue
        t = Math.min(1, Math.log1p(v) / logUst)
        alfa = (0.42 + 0.5 * t) * yumusak(v, 0.12, 0.45)          // keskin kenar, kenar yumuşatmalı geçiş
      } else {
        const b = kus[i]
        if (b < ASGARI_KUS * 0.5) continue
        const guven = yumusak(b, ASGARI_KUS * 0.5, ASGARI_KUS)
        if (tur[i] < 0.05) {                                       // yeterli kuş kaydı var, tür yok → gri
          if (b < YOKLUK_ESIGI) continue
          const j = i * 4
          px[j] = 120; px[j + 1] = 130; px[j + 2] = 150; px[j + 3] = 56 * guven
          continue
        }
        t = Math.min(1, this.pay(tur[i], b) / this.ust)
        alfa = (0.42 + 0.5 * t) * guven
      }
      const p = Math.round(t * 255) * 3, j = i * 4
      px[j] = PALET[p]; px[j + 1] = PALET[p + 1]; px[j + 2] = PALET[p + 2]; px[j + 3] = alfa * 255
    }
    c.putImageData(resim, 0, 0)
  }
}
