import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Loader2, MapPin, MousePointerClick } from 'lucide-react'
import { api } from '../api'
import type { Gozlem, KonumSonucu, KonumYeri, Tur, YerSatiri } from '../api'
import { sayi, useVeri } from '../yardimcilar'
import { GozlemKatmani, RENK_GECISI } from './GozlemKatmani'
import type { IsiModu, Olcek } from './GozlemKatmani'

/* ---------------------------------------------------------------------
   Gerçek altlıklar (ücretsiz, anahtarsız)
   --------------------------------------------------------------------- */
type Altlik = 'harita' | 'arazi'

const ALTLIKLAR: Record<Altlik, { url: string; secenek: L.TileLayerOptions }> = {
  harita: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    secenek: { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> katkıcıları' },
  },
  arazi: {
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    secenek: { maxZoom: 15, subdomains: 'abc', attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · SRTM · <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)' },
  },
}
const VERI_ATFI = 'Gözlemler: <a href="https://www.inaturalist.org">iNaturalist</a> araştırma düzeyi, <a href="https://www.gbif.org/dataset/50c9509d-22c7-4a22-a47d-8c48425ef4a7">GBIF</a> üzerinden'

const NOKTA_IKONU = L.divIcon({ className: 'harita-nokta', html: '<span></span>', iconSize: [22, 22], iconAnchor: [11, 11] })
const DUNYA: L.LatLngExpression = [28, 12]

const DURUM: Record<KonumSonucu['durum'], { baslik: string; renk: string; zemin: string }> = {
  bolgede: { baslik: 'Bölgede yaygın', renk: '#23784a', zemin: '#e2f3e7' },
  seyrek: { baslik: 'Bölgede seyrek', renk: '#95640a', zemin: '#fdf1d6' },
  kayit_yok: { baslik: 'Beklenmeyen tür', renk: '#b0304f', zemin: '#fde0e6' },
  bilinmiyor: { baslik: 'Kontrol edilemedi', renk: '#565c58', zemin: '#eef0ec' },
}

const ulkeAdlari = new Intl.DisplayNames(['tr'], { type: 'region' })
export const ulkeAdi = (kod?: string | null) => {
  if (!kod) return ''
  try { return ulkeAdlari.of(kod) ?? kod } catch { return kod }
}

export const yuzdeMetni = (oran: number | null | undefined) => {
  if (oran == null) return '—'
  if (oran === 0) return '%0'
  // %13,4 · %2,86 · %0,65 · %0,042: %1'in altında üçüncü ondalık yalnızca gerçekten gerekiyorsa (%0,1'in altı) yazılır
  const basamak = oran >= 0.1 ? 1 : oran >= 0.001 ? 2 : 3
  return `%${(oran * 100).toLocaleString('tr-TR', { minimumFractionDigits: basamak, maximumFractionDigits: basamak })}`
}

/* ---------------------------------------------------------------------
   Harita
   --------------------------------------------------------------------- */
function Harita({ tur, konum, onTikla, yukseklik }: {
  tur: Tur; konum: [number, number] | null; onTikla?: (k: [number, number]) => void; yukseklik: number
}) {
  const kutu = useRef<HTMLDivElement>(null)
  const harita = useRef<L.Map | null>(null)
  const altlikKatmani = useRef<L.TileLayer | null>(null)
  const isiKatmani = useRef<GozlemKatmani | null>(null)
  const konumKatmani = useRef<L.LayerGroup | null>(null)
  const tiklama = useRef(onTikla)
  tiklama.current = onTikla

  const [altlik, setAltlik] = useState<Altlik>('harita')
  const [mod, setMod] = useState<IsiModu>('yogunluk')
  const [olcek, setOlcek] = useState<Olcek | null>(null)

  useEffect(() => {
    if (!kutu.current || harita.current) return
    const h = L.map(kutu.current, { scrollWheelZoom: false, worldCopyJump: true, zoomControl: false, minZoom: 2 })
      .setView(konum ?? DUNYA, konum ? 8 : 2)
    L.control.zoom({ position: 'bottomright' }).addTo(h)
    h.attributionControl.addAttribution(VERI_ATFI)
    h.on('click', (e: L.LeafletMouseEvent) => tiklama.current?.([+e.latlng.lat.toFixed(4), +e.latlng.lng.toFixed(4)]))
    harita.current = h
    // Kutu boyutu değişince (pencere, ızgara) Leaflet'in karoları yeniden hesaplaması gerekir
    const gozlemci = new ResizeObserver(() => h.invalidateSize())
    gozlemci.observe(kutu.current)
    return () => { gozlemci.disconnect(); h.remove(); harita.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!harita.current) return
    altlikKatmani.current?.remove()
    const a = ALTLIKLAR[altlik]
    altlikKatmani.current = L.tileLayer(a.url, a.secenek).addTo(harita.current)
  }, [altlik])

  useEffect(() => {
    if (!harita.current || !tur.inat) return
    isiKatmani.current?.remove()
    setOlcek(null)
    isiKatmani.current = new GozlemKatmani(tur.inat.gbif_key, mod, setOlcek).addTo(harita.current)
  }, [tur, mod])

  useEffect(() => {
    if (!harita.current) return
    konumKatmani.current?.remove()
    if (!konum) return
    konumKatmani.current = L.layerGroup([
      L.circle(konum, { radius: 50_000, color: '#141816', weight: 1.4, dashArray: '5 6', fillColor: '#141816', fillOpacity: 0.05 }),
      L.marker(konum, { icon: NOKTA_IKONU }),
    ]).addTo(harita.current)
  }, [konum])

  return (
    <div className="harita-sarici">
      <div ref={kutu} className="harita" style={{ minHeight: yukseklik }} />

      <div className="harita-baslik">
        <strong>{tur.turkce_ad} {mod === 'yogunluk' ? 'gözlem yoğunluğu' : 'kuşlar içindeki payı'}</strong>
        <span>Kaynak: iNaturalist araştırma düzeyi gözlemler (GBIF) · 2026</span>
      </div>

      <div className="harita-kontroller">
        <div className="segment kucuk cam">
          <button className={altlik === 'harita' ? 'secili' : ''} onClick={() => setAltlik('harita')}>Harita</button>
          <button className={altlik === 'arazi' ? 'secili' : ''} onClick={() => setAltlik('arazi')}>Arazi</button>
        </div>
        <div className="segment kucuk cam">
          <button className={mod === 'yogunluk' ? 'secili' : ''} onClick={() => setMod('yogunluk')}
            title="Hücredeki gözlem sayısı (log ölçek)">Yoğunluk</button>
          <button className={mod === 'pay' ? 'secili' : ''} onClick={() => setMod('pay')}
            title="Hücredeki kuş gözlemlerinin yüzde kaçı bu tür">Pay</button>
        </div>
      </div>

      <div className="harita-lejant genis">
        <div className="lejant-ust">
          {mod === 'yogunluk' ? 'Hücredeki gözlem sayısı (log)' : 'Hücredeki kuş gözlemleri içinde payı'}
        </div>
        <div className="lejant-olcek">
          <span>{mod === 'yogunluk' ? '1' : '%0'}</span>
          <i style={{ background: RENK_GECISI }} />
          <span>{olcek ? (mod === 'yogunluk' ? `${sayi(Math.round(olcek.ust))}+` : `${yuzdeMetni(olcek.ust)}+`) : '…'}</span>
        </div>
        <div className="lejant-alt">
          {mod === 'yogunluk'
            ? 'kırmızı: görünen alandaki en yoğun hücreler'
            : <>az gözlemli hücreler ortalamaya çekilir · <span className="lejant-gri" /> yeterli kayıt var, tür yok</>}
        </div>
      </div>

      {onTikla && !konum && (
        <div className="harita-ipucu"><MousePointerClick size={14} /> Fotoğrafın çekildiği yeri haritada işaretle</div>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------------
   Türün en çok görüldüğü yerler
   --------------------------------------------------------------------- */
type Duzey = 'ulkeler' | 'sehirler'
type Siralama = 'sayi' | 'pay'

function YerListesi({ tur }: { tur: Tur }) {
  const { veri, yukleniyor, hata } = useVeri(() => api.dagilim(tur.sinif_id), [tur.sinif_id])
  const [duzey, setDuzey] = useState<Duzey>('sehirler')
  const [siralama, setSiralama] = useState<Siralama>('sayi')
  const satirlar = veri?.[duzey][siralama] ?? []
  const deger = (s: YerSatiri) => (siralama === 'sayi' ? s.sayi : s.oran ?? 0)
  const enCok = Math.max(...satirlar.map(deger), 1e-9)
  const turAdi = tur.turkce_ad.toLocaleLowerCase('tr-TR')

  return (
    <div className="yer-listesi">
      <div className="panel-baslik">
        En çok nerede görülüyor?
        {veri && <span>{sayi(veri.ulke_sayisi)} ülkede {sayi(veri.toplam)} gözlem</span>}
      </div>
      <div className="yer-secimleri">
        <div className="segment kucuk">
          <button className={duzey === 'sehirler' ? 'secili' : ''} onClick={() => setDuzey('sehirler')}>Şehir / ilçe</button>
          <button className={duzey === 'ulkeler' ? 'secili' : ''} onClick={() => setDuzey('ulkeler')}>Ülke</button>
        </div>
        <div className="segment kucuk">
          <button className={siralama === 'sayi' ? 'secili' : ''} onClick={() => setSiralama('sayi')}>En çok gözlem</button>
          <button className={siralama === 'pay' ? 'secili' : ''} onClick={() => setSiralama('pay')}>En yüksek pay</button>
        </div>
      </div>

      {yukleniyor && !veri && <div className="meta-satiri"><Loader2 size={14} className="donen" /> Ülke ve şehirler sayılıyor…</div>}
      {hata && !veri && <div className="meta-satiri">Gözlem verisine şu an ulaşılamıyor.</div>}

      <ol className="sehir-listesi">
        {satirlar.map((s, i) => {
          const ad = duzey === 'ulkeler' ? ulkeAdi(s.kod) : s.ad
          const ust = duzey === 'ulkeler' ? null : [s.bolge && s.bolge !== s.ad ? s.bolge : null, ulkeAdi(s.ulke)].filter(Boolean).join(', ')
          return (
            <li key={s.kod} title={s.toplam_kus ? `${ad}: ${sayi(s.toplam_kus)} kuş gözleminin ${sayi(s.sayi)} tanesi ${turAdi}` : undefined}>
              <span className="sehir-no">{i + 1}</span>
              <span className="sehir-ad">{ad}{ust && <small>{ust}</small>}</span>
              <span className="sehir-oran">{siralama === 'sayi' ? sayi(s.sayi) : yuzdeMetni(s.oran)}</span>
              <span className="sehir-cubuk"><i style={{ width: `${(deger(s) / enCok) * 100}%` }} /></span>
              <span className="sehir-alt">
                {siralama === 'sayi'
                  ? <>kuş gözlemlerinin {yuzdeMetni(s.oran)} kadarı</>
                  : <>{sayi(s.toplam_kus ?? 0)} kuş gözleminin {sayi(s.sayi)} tanesi</>}
              </span>
            </li>
          )
        })}
      </ol>

      {veri && (
        <p className="kart-alt yer-notu">
          {siralama === 'sayi'
            ? 'Ham sayı, gözlemcinin çok olduğu yerleri öne çıkarır. Türün bir yerde ne kadar baskın olduğunu “En yüksek pay” gösterir.'
            : `Pay listesine yalnızca en az ${sayi(veri.esik[duzey === 'ulkeler' ? 'ulke' : 'sehir'])} kuş gözlemi olan yerler girer; birkaç kayıtlı yerler yanıltmasın.`}
        </p>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------------
   Konum değerlendirmesi (Tespit sonucu)
   --------------------------------------------------------------------- */
const DUZEY_ADI: Record<KonumYeri['duzey'], string> = { sehir: 'şehir/ilçe', bolge: 'il/bölge', ulke: 'ülke' }
const yerAdi = (y: KonumYeri) => (y.duzey === 'ulke' ? ulkeAdi(y.ulke) || y.ad : y.ad)

function KonumKarti({ tur, sonuc, konum, sorguluyor }: {
  tur: Tur; sonuc: KonumSonucu | null; konum: [number, number]; sorguluyor: boolean
}) {
  const durum = sonuc ? DURUM[sonuc.durum] : null
  const yerler = sonuc?.yerler ?? []
  // Cümle için yeterince kuş gözlemi olan en dar birim (ilçe → il → ülke)
  const ana = yerler.find((y) => (y.toplam_kus ?? 0) >= (sonuc?.esik ?? 100)) ?? null
  const digerleri = yerler.filter((y) => y !== ana)
  const turAdi = tur.turkce_ad.toLocaleLowerCase('tr-TR')

  return (
    <div className="bolge-karti" style={{ background: durum?.zemin ?? '#f4f5f2' }}>
      <div className="meta-satiri" style={{ padding: 0 }}>
        <MapPin size={14} />
        {yerler.length ? yerler.map(yerAdi).join(', ') : `${sayi(konum[0], 3)}, ${sayi(konum[1], 3)}`}
      </div>
      {sorguluyor || !sonuc ? (
        <div className="meta-satiri"><Loader2 size={14} className="donen" /> iNaturalist gözlemleri sorgulanıyor…</div>
      ) : (
        <>
          <strong style={{ color: durum!.renk, fontSize: 17 }}>{durum!.baslik}</strong>
          {ana ? (
            <p className="bolge-cumle">
              {yerAdi(ana)}: kuş gözlemlerinin <b>{yuzdeMetni(ana.oran)}</b> kadarı {turAdi}
              {ana.sira ? <> · {DUZEY_ADI[ana.duzey]}deki {sayi(ana.tur_sayisi)} tür içinde <b>{ana.sira}.</b> sırada</> : <> · burada hiç kaydı yok</>}
            </p>
          ) : yerler.length ? (
            <p className="bolge-cumle">Bu yerde pay hesaplamaya yetecek kuş gözlemi yok ({sayi(yerler[0].toplam_kus ?? 0)}).</p>
          ) : (
            <p className="bolge-cumle">Nokta bir ülke sınırının içinde değil (deniz?).</p>
          )}
          {digerleri.length > 0 && (
            <ul className="bolge-diger">
              {digerleri.map((y) => (
                <li key={y.kod}><span>{yerAdi(y)}</span><b>{yuzdeMetni(y.oran)}</b>{y.sira ? <small>{y.sira}. sıra</small> : <small>kayıt yok</small>}</li>
              ))}
            </ul>
          )}
          {sonuc.cevre_kayit != null && <span className="kart-alt">50 km çevrede {sayi(sonuc.cevre_kayit)} gözlem</span>}
        </>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------------
   Panel: tür bilgisi + harita + (gözlem varsa) konum değerlendirmesi + yerler
   --------------------------------------------------------------------- */
export function TurDagilimi({ tur, gozlem, onGozlemGuncellendi, yukseklik = 560 }: {
  tur: Tur; gozlem?: Gozlem; onGozlemGuncellendi?: (g: Gozlem) => void; yukseklik?: number
}) {
  const kayitli: [number, number] | null =
    gozlem && gozlem.enlem != null && gozlem.boylam != null ? [gozlem.enlem, gozlem.boylam] : null
  const [konum, setKonum] = useState<[number, number] | null>(kayitli)
  const [sonuc, setSonuc] = useState<KonumSonucu | null>(null)
  const [sorguluyor, setSorguluyor] = useState(false)
  const [kaydediliyor, setKaydediliyor] = useState(false)
  const inat = tur.inat

  useEffect(() => {
    if (!gozlem || !konum) { setSonuc(null); return }
    let iptal = false
    setSorguluyor(true)
    api.bolge(tur.sinif_id, konum[0], konum[1])
      .then((s) => !iptal && setSonuc(s))
      .catch(() => !iptal && setSonuc(null))
      .finally(() => !iptal && setSorguluyor(false))
    return () => { iptal = true }
  }, [konum, tur.sinif_id, gozlem])

  async function konumuKaydet() {
    if (!gozlem || !konum || !onGozlemGuncellendi) return
    setKaydediliyor(true)
    try { onGozlemGuncellendi(await api.konumKaydet(gozlem.id, konum[0], konum[1])) } finally { setKaydediliyor(false) }
  }

  const kaydedilmemis = gozlem && konum && (!kayitli || konum[0] !== kayitli[0] || konum[1] !== kayitli[1])

  return (
    <div className="dagilim-izgara">
      <Harita tur={tur} konum={konum} yukseklik={yukseklik} onTikla={gozlem ? setKonum : undefined} />

      <aside className="dagilim-panel">
        <div className="tur-baslik">
          {inat && <img src={inat.foto.url} alt={tur.turkce_ad} title={inat.foto.atif} />}
          <div>
            <div className="tur-ad">{tur.turkce_ad}</div>
            <div className="latin">{tur.bilimsel_ad} · {tur.ingilizce_ad}</div>
            {inat && <div className="kart-alt">iNaturalist’te {sayi(inat.dunya)} araştırma düzeyi gözlem</div>}
          </div>
        </div>

        {gozlem && konum && <KonumKarti tur={tur} sonuc={sonuc} konum={konum} sorguluyor={sorguluyor} />}

        {kaydedilmemis && onGozlemGuncellendi && (
          <button className="dugme ikincil" onClick={konumuKaydet} disabled={kaydediliyor}>
            {kaydediliyor ? <Loader2 size={15} className="donen" /> : <MapPin size={15} />} Bu konumu gözleme kaydet
          </button>
        )}

        <YerListesi tur={tur} />

        <p className="kart-alt" style={{ margin: 'auto 0 0', lineHeight: 1.5 }}>
          Pay = yerdeki türün gözlem sayısı / yerdeki tüm kuş gözlemleri. Sayımlar iNaturalist’in GBIF’e aktardığı
          açık lisanslı araştırma düzeyi gözlemlerden yapılır.
          {inat && <> Fotoğraf: {inat.foto.atif.replace('(c) ', '© ')}.</>}
        </p>
      </aside>
    </div>
  )
}
