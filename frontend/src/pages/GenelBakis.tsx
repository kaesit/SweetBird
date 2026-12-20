import type { ReactNode } from 'react'
import { AlertTriangle, ArrowUpRight, Bird, Camera, ChevronRight, Cpu, Plus, ShieldCheck, TrendingUp } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { api } from '../api'
import type { Gozlem, Ozet } from '../api'
import { Cubuklar, CokluDalga, DalgaCizgi, KutuBoyutlari, YarimGosterge } from '../components/Grafikler'
import { KusKahraman } from '../components/KusKahraman'
import type { Isaret } from '../components/KusKahraman'
import type { Sayfa } from '../App'
import { DUSUK_GUVEN, gecenSure, modelAdi, sayi, useVeri, yuzde } from '../yardimcilar'

/* ---------- Yardımcılar ---------- */

function isaretler(o: Ozet): Isaret[] {
  const m = o.ana_model
  return [
    { px: 480, py: 95, lx: -40, ly: -250, hiza: 'start', cx: 180, cy: -20,
      baslik: 'Tespit modeli', deger: modelAdi(m.mimari), birim: '', durum: `m000 · ${m.epoch} epoch` },
    { px: 1000, py: 560, lx: 1120, ly: -140, hiza: 'start', cx: 1170, cy: 120,
      baslik: 'Kutu hassasiyeti', deger: yuzde(m.metrikler.map50_95), birim: '%', durum: 'mAP50-95' },
    { px: 470, py: 650, lx: 400, ly: 990, hiza: 'end', cx: 390, cy: 880,
      baslik: 'Tespit oranı', deger: yuzde(m.metrikler.map50), birim: '%', durum: 'mAP50' },
    { px: 1460, py: 1000, lx: 1100, ly: 1350, hiza: 'start', cx: 1240, cy: 1230,
      baslik: 'Bölgesel tür', deger: String(o.tur_sayisi), birim: 'tür', durum: 'sınıf' },
  ]
}

/** Ana modelin ±%5 pay modellerine göre mAP50-95 farkı (yüzde puan). */
function payFarki(o: Ozet): number | null {
  const komsular = (o.pay_deneyi[o.ana_model.mimari] ?? []).filter((n) => Math.abs(n.pay) === 5)
  if (!komsular.length) return null
  const ort = komsular.reduce((t, n) => t + n.map50_95, 0) / komsular.length
  return (o.ana_model.metrikler.map50_95 - ort) * 100
}

type Durum = { metin: string; renk: string }

function gozlemDurumu(g: Gozlem): Durum {
  const en = g.tespitler[0]
  if (!en) return { metin: 'Kuş yok', renk: '#979c98' }
  if (en.guven < DUSUK_GUVEN) return { metin: 'Doğrulama bekliyor', renk: '#d98e1f' }
  return { metin: 'Yüksek güven', renk: '#2f9a5b' }
}

function bugunMu(iso: string) {
  const d = new Date(iso)
  const b = new Date()
  return d.getFullYear() === b.getFullYear() && d.getMonth() === b.getMonth() && d.getDate() === b.getDate()
}

function saat(iso: string | Date) {
  return new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
}

function KartBasligi({ baslik, git }: { baslik: string; git?: () => void }) {
  return (
    <div className="kart-baslik">
      <span>{baslik}</span>
      {git && (
        <button className="ikon-dugme" onClick={git} aria-label={`${baslik} ayrıntıları`}>
          <ArrowUpRight size={14} />
        </button>
      )}
    </div>
  )
}

/* ---------- Sayfa ---------- */

export function GenelBakis({ git }: { git: (s: Sayfa) => void }) {
  const { veri: o, hata } = useVeri(api.ozet)
  const bugun = new Date().toLocaleDateString('tr-TR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

  return (
    <>
      <header className="ust-bilgi">
        <div>
          <p className="selam">Merhaba,</p>
          <h1 className="buyuk-baslik">Gözlemci.</h1>
          <p className="alt-baslik">Bugünkü kuş gözlem özetin burada.</p>
        </div>
        <div className="ust-sag">
          <span className="tarih">{bugun}</span>
          <button className="dugme" onClick={() => git('tespit')}><Camera size={16} /> Fotoğraf analiz et</button>
          <span className="avatar-sarici"><span className="avatar"><img src="/kus/kizilgerdan.png" alt="" /></span></span>
        </div>
      </header>

      {hata && <div className="hata-kutusu">Veriler alınamadı: {hata}. Backend çalışıyor mu?</div>}

      {o && (
        <div className="genel-izgara">
          <KusKahraman isaretler={isaretler(o)} not={'Fotoğraftan türe,\nsaniyeler içinde.'} />

          <div>
            <div className="metrik-izgara">
              <MetrikKartlari o={o} git={git} />
            </div>
            <div className="alt-izgara">
              <ZamanCizelgesi gozlemler={o.son_gozlemler} git={git} />
              <OneCikanlar o={o} git={git} />
            </div>
          </div>
        </div>
      )}
    </>
  )
}

/* ---------- Metrik kartları ---------- */

function MetrikKartlari({ o, git }: { o: Ozet; git: (s: Sayfa) => void }) {
  const m = o.ana_model
  const fark = payFarki(o)
  const g = o.gozlemler
  const gunluk = g.gunluk.map((d) => d.adet)
  const sonYedi = gunluk.slice(-7).reduce((t, d) => t + d, 0)

  // Son gözlemlerdeki tür dağılımı (en sık 12 tür)
  const turSayilari = new Map<number, number>()
  o.son_gozlemler.forEach((gz) => gz.tespitler.forEach((t) => turSayilari.set(t.sinif_id, (turSayilari.get(t.sinif_id) ?? 0) + 1)))
  const turCubuklari = [...turSayilari.values()].sort((a, b) => a - b).slice(-12)
  const katalogOrani = g.gorulen_tur_sayisi / o.tur_sayisi

  return (
    <>
      <section className="kart yesil-gradyan">
        <KartBasligi baslik="Kutu hassasiyeti" git={() => git('modeller')} />
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10 }}>
          <div className="deger">{yuzde(m.metrikler.map50_95)}</div>
          {fark != null && <span className="cip yesil" style={{ marginBottom: 2 }} title="±%5 pay modellerinin ortalamasına göre">+{sayi(fark, 1)} puan</span>}
        </div>
        <div className="birim">% mAP50-95</div>
        <div style={{ marginTop: 'auto' }}><KutuBoyutlari /></div>
        <div className="kart-ayak" style={{ paddingTop: 0 }}><span className="soluk">iç: dar (−%10)</span><span className="soluk">dış: geniş (+%10)</span></div>
      </section>

      <section className="kart gunes-gradyan">
        <KartBasligi baslik="Tespit oranı" git={() => git('modeller')} />
        <div className="deger">{yuzde(m.metrikler.map50)}</div>
        <div className="birim">% mAP50</div>
        <div style={{ marginTop: 'auto' }}>
          <CokluDalga yukseklik={58} seriler={[
            { degerler: m.egri.map50.slice(20), renk: '#c8552f' },
            { degerler: m.egri.precision.slice(20), renk: '#c8552f', opaklik: 0.35 },
            { degerler: m.egri.recall.slice(20), renk: '#c8552f', opaklik: 0.2 },
          ]} />
        </div>
        <div className="kart-ayak" style={{ paddingTop: 4 }}><span className="soluk">20. epoch</span><span>Kararlı · {m.epoch}. epoch</span></div>
      </section>

      <section className="kart">
        <KartBasligi baslik="Precision" git={() => git('modeller')} />
        <div className="deger">{yuzde(m.metrikler.precision)}</div>
        <div className="birim">%</div>
        <div style={{ marginTop: 'auto' }}>
          <Cubuklar degerler={m.egri.precision.slice(-26).map((d) => d - 0.85)} yukseklik={58} />
        </div>
        <div className="kart-ayak"><span>Recall %{yuzde(m.metrikler.recall)}</span><span className="soluk">son 26 epoch</span></div>
      </section>

      <section className="kart">
        <KartBasligi baslik="Gözlemler" git={() => git('tespit')} />
        <div className="deger">{sayi(g.gozlem_sayisi)}</div>
        <div className="birim">analiz edilen fotoğraf</div>
        <div style={{ marginTop: 'auto' }}>
          <DalgaCizgi degerler={gunluk} renk="#6a5ae0" yukseklik={48} dolgu />
        </div>
        <div className="kart-ayak" style={{ paddingTop: 4 }}>
          <span className="soluk">Son 14 gün</span>
          <span className="cip mavi">+{sonYedi} bu hafta</span>
        </div>
      </section>

      <section className="kart pembe-gradyan">
        <KartBasligi baslik="Ortalama güven" git={() => git('tespit')} />
        <div className="deger">{yuzde(g.ort_guven)}</div>
        <div className="birim">{g.ort_guven == null ? 'henüz tespit yok' : '% tespit başına'}</div>
        <div style={{ marginTop: 'auto', padding: '0 8px' }}><YarimGosterge oran={g.ort_guven} /></div>
        <div className="kart-ayak" style={{ paddingTop: 0 }}><span className="soluk">Düşük</span><span className="soluk">Yüksek</span></div>
      </section>

      <section className="kart">
        <KartBasligi baslik="Tür çeşitliliği" git={() => git('turler')} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
          <div>
            <div className="deger">{g.gorulen_tur_sayisi}<small> / {o.tur_sayisi}</small></div>
            <div className="birim">gözlemlenen tür</div>
          </div>
          {turCubuklari.length > 1 && (
            <div style={{ width: '46%' }}><Cubuklar degerler={turCubuklari} yukseklik={52} vurguAdet={2} /></div>
          )}
        </div>
        <div style={{ marginTop: 'auto' }}>
          <div className="guven-cubugu" style={{ height: 8 }}>
            <div style={{ width: `${katalogOrani * 100}%` }} />
          </div>
        </div>
        <div className="kart-ayak" style={{ paddingTop: 8 }}>
          <span>%{sayi(katalogOrani * 100)} katalog</span><span className="soluk">{sayi(g.tespit_sayisi)} tespit</span>
        </div>
      </section>
    </>
  )
}

/* ---------- Bugünkü zaman çizelgesi ---------- */

const BASLANGIC_SAATI = 6
const BITIS_SAATI = 22

function ZamanCizelgesi({ gozlemler, git }: { gozlemler: Gozlem[]; git: (s: Sayfa) => void }) {
  const bugunku = gozlemler.filter((g) => bugunMu(g.olusturma))
  const simdi = new Date()
  const konum = (d: Date) => {
    const s = d.getHours() + d.getMinutes() / 60
    return Math.min(Math.max((s - BASLANGIC_SAATI) / (BITIS_SAATI - BASLANGIC_SAATI), 0), 1) * 100
  }
  const etiketler = [6, 9, 12, 15, 18, 21]

  return (
    <section className="kart">
      <div className="kart-baslik">
        <span>Bugünkü gözlemler</span>
        <button className="ikon-dugme" onClick={() => git('tespit')} aria-label="Yeni gözlem ekle"><Plus size={15} /></button>
      </div>
      <div className="zaman-izi" aria-label="Bugünkü gözlemlerin saat çizelgesi">
        <div className="ray" />
        {bugunku.map((g) => (
          <span key={g.id} className="olay" title={`${saat(g.olusturma)} · ${g.tespitler[0]?.tur.turkce_ad ?? 'Kuş yok'}`}
            style={{ left: `${konum(new Date(g.olusturma))}%`, background: gozlemDurumu(g).renk }} />
        ))}
        <div className="imlec" style={{ left: `${konum(simdi)}%` }}><span>{saat(simdi)}</span></div>
      </div>
      <div className="zaman-etiketleri">
        {etiketler.map((s) => <span key={s}>{String(s).padStart(2, '0')}:00</span>)}
      </div>

      {bugunku.length === 0 ? (
        <div className="bos-durum" style={{ paddingTop: 10 }}>
          <Bird size={24} />
          Bugün henüz gözlem yok.
          <button className="dugme ikincil" onClick={() => git('tespit')}>Fotoğraf yükle</button>
        </div>
      ) : (
        <ul className="liste">
          {bugunku.slice(0, 3).map((g) => {
            const durum = gozlemDurumu(g)
            const en = g.tespitler[0]
            return (
              <li key={g.id} className="liste-ogesi">
                <span className="nokta" style={{ background: durum.renk }} />
                <img className="kucuk-foto" src={g.foto_url} alt="" loading="lazy" />
                <div className="liste-metin">
                  <strong>{en ? en.tur.turkce_ad : 'Kuş bulunamadı'}</strong>
                  <span>{saat(g.olusturma)} · {modelAdi(g.model)}{en ? ` · %${yuzde(en.guven, 0)}` : ''}</span>
                </div>
                <span className="durum-metni" style={{ color: durum.renk }}>{durum.metin}</span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/* ---------- Öne çıkanlar ---------- */

interface Bulgu { ikon: LucideIcon; renk: string; zemin: string; baslik: ReactNode; alt: string; sayfa: Sayfa }

function OneCikanlar({ o, git }: { o: Ozet; git: (s: Sayfa) => void }) {
  const fark = payFarki(o)
  const m000 = Object.fromEntries(
    Object.entries(o.pay_deneyi).map(([mimari, n]) => [mimari, n.find((x) => x.pay === 0)?.map50_95 ?? 0]))
  const v10Farki = ((m000.yolov10n ?? 0) - (m000.yolov8n ?? 0)) * 100

  const dogrulanacak = o.son_gozlemler.flatMap((g) => g.tespitler).filter((t) => t.guven < DUSUK_GUVEN).length
  const turSayilari = new Map<string, number>()
  o.son_gozlemler.forEach((g) => g.tespitler.forEach((t) => turSayilari.set(t.tur.turkce_ad, (turSayilari.get(t.tur.turkce_ad) ?? 0) + 1)))
  const enSik = [...turSayilari.entries()].sort((a, b) => b[1] - a[1])[0]
  const sonGozlem = o.son_gozlemler[0]

  const bulgular: Bulgu[] = [
    {
      ikon: TrendingUp, renk: '#2f9a5b', zemin: '#e2f3e7', sayfa: 'modeller',
      baslik: fark != null
        ? <>m000'ın kutu hassasiyeti, ±%5 modellerinin ortalamasından <b>{sayi(fark, 1)} puan</b> yüksek</>
        : 'Pay deneyi sonuçları',
      alt: 'Pay deneyi · mAP50-95',
    },
    {
      ikon: Cpu, renk: '#7a5ae0', zemin: '#ece6fd', sayfa: 'modeller',
      baslik: <>YOLOv10n kutu hassasiyetinde <b>{v10Farki >= 0 ? '+' : ''}{sayi(v10Farki, 1)} puan</b> {v10Farki >= 0 ? 'önde' : 'geride'}</>,
      alt: 'Model karşılaştırması',
    },
    dogrulanacak > 0
      ? { ikon: AlertTriangle, renk: '#c98318', zemin: '#fdf1d8', sayfa: 'tespit',
          baslik: <><b>{dogrulanacak} tespit</b> %50'nin altında güvenle; doğrulama bekliyor</>,
          alt: sonGozlem ? gecenSure(sonGozlem.olusturma) : 'Son analizler' }
      : { ikon: Bird, renk: '#c98318', zemin: '#fdf1d8', sayfa: enSik ? 'turler' : 'tespit',
          baslik: enSik ? <>En sık görülen: <b>{enSik[0]}</b> ({enSik[1]})</> : 'İlk fotoğrafını yükleyerek başla',
          alt: enSik ? 'Son gözlemler' : 'Henüz gözlem yok' },
    {
      ikon: ShieldCheck, renk: '#2f9a5b', zemin: '#e2f3e7', sayfa: 'dokuman',
      baslik: 'Saklanan fotoğraflarda konum (EXIF) bilgisi bulunmuyor',
      alt: 'Gizlilik',
    },
  ]

  return (
    <section className="kart">
      <KartBasligi baslik="Öne çıkanlar" git={() => git('modeller')} />
      <ul className="liste">
        {bulgular.map((b, i) => (
          <li key={i} className="liste-ogesi tiklanir" onClick={() => git(b.sayfa)} role="link" tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && git(b.sayfa)}>
            <span className="liste-ikon" style={{ background: b.zemin, color: b.renk }}><b.ikon size={16} strokeWidth={1.9} /></span>
            <div className="liste-metin">
              <strong style={{ fontWeight: 480, whiteSpace: 'normal' }}>{b.baslik}</strong>
              <span>{b.alt}</span>
            </div>
            <ChevronRight size={16} color="#979c98" />
          </li>
        ))}
      </ul>
    </section>
  )
}
