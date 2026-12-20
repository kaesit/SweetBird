import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AlertTriangle, ArrowLeft, Bird, Braces, Check, Copy, Feather, Info, Play, Rocket, ScanSearch, Search, ShieldCheck } from 'lucide-react'
import { api } from '../api'
import type { Sayfa } from '../App'
import { modelAdi, payEtiketi, sayi, useVeri, yuzde } from '../yardimcilar'
import './dokuman.css'

/* =====================================================================
   Küçük yardımcı bileşenler
   ===================================================================== */

type Dil = 'bash' | 'js' | 'python' | 'json'

const DESEN = /(\/\/[^\n]*|#[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')(\s*:)?|\b(true|false|null|None|True|False)\b|\b(const|let|await|async|import|from|with|as|for|in|def|return|new|print|if|else)\b|(-?\b\d+(?:\.\d+)?\b)|((?:^|\s)--?[a-zA-Z][\w-]*)/gm

/** Bağımlılık gerektirmeyen basit sözdizimi renklendirme. */
function vurgula(kod: string, dil: Dil): ReactNode[] {
  const parcalar: ReactNode[] = []
  let son = 0
  let i = 0
  for (const e of kod.matchAll(DESEN)) {
    const [tum, yorum, metin, iki, sabit, kelime, sayiDeger, bayrak] = e
    if (e.index! > son) parcalar.push(kod.slice(son, e.index))
    let sinif = ''
    if (yorum) sinif = dil === 'json' ? '' : 'k-yorum'
    else if (metin) sinif = iki ? 'k-anahtar' : 'k-metin'
    else if (sabit) sinif = 'k-sabit'
    else if (kelime) sinif = dil === 'json' || dil === 'bash' ? '' : 'k-kelime'
    else if (sayiDeger) sinif = 'k-sayi'
    else if (bayrak) sinif = dil === 'bash' ? 'k-bayrak' : ''
    parcalar.push(sinif ? <span key={i++} className={sinif}>{tum}</span> : tum)
    son = e.index! + tum.length
  }
  parcalar.push(kod.slice(son))
  return parcalar
}

interface KodSekmesi { ad: string; dil: Dil; kod: string }

function Kod({ sekmeler, baslik }: { sekmeler: KodSekmesi[]; baslik?: string }) {
  const [secili, setSecili] = useState(0)
  const [kopyalandi, setKopyalandi] = useState(false)
  const aktif = sekmeler[secili]

  function kopyala() {
    navigator.clipboard?.writeText(aktif.kod).then(() => {
      setKopyalandi(true)
      setTimeout(() => setKopyalandi(false), 1500)
    })
  }

  return (
    <div className="kod">
      <div className="kod-ust">
        {baslik && <span className="baslik">{baslik}</span>}
        {!baslik && <span className="baslik" />}
        {sekmeler.length > 1 && sekmeler.map((s, i) => (
          <button key={s.ad} className={`kod-sekme ${i === secili ? 'secili' : ''}`} onClick={() => setSecili(i)}>{s.ad}</button>
        ))}
        <button className="kopyala" onClick={kopyala} aria-label="Kodu kopyala">
          {kopyalandi ? <Check size={13} /> : <Copy size={13} />} {kopyalandi ? 'Kopyalandı' : 'Kopyala'}
        </button>
      </div>
      <pre><code>{vurgula(aktif.kod, aktif.dil)}</code></pre>
    </div>
  )
}

function UcNokta({ metod, yol }: { metod: 'GET' | 'POST' | 'PATCH' | 'DELETE'; yol: string }) {
  return (
    <div className="uc-nokta-basligi">
      <span className={`metod ${metod.toLowerCase()}`}>{metod}</span>
      <code>{yol}</code>
    </div>
  )
}

interface Parametre { ad: string; tip: string; zorunlu?: boolean; aciklama: ReactNode }

function Parametreler({ satirlar, konum = 'Ad' }: { satirlar: Parametre[]; konum?: string }) {
  return (
    <table className="param-tablosu">
      <thead><tr><th>{konum}</th><th>Tip</th><th>Açıklama</th></tr></thead>
      <tbody>
        {satirlar.map((p) => (
          <tr key={p.ad}>
            <td><span className="ad">{p.ad}</span>{p.zorunlu && <span className="zorunlu">zorunlu</span>}</td>
            <td><span className="tip">{p.tip}</span></td>
            <td>{p.aciklama}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Not({ tur, children }: { tur: 'bilgi' | 'uyari'; children: ReactNode }) {
  return (
    <div className={`not-kutusu ${tur}`}>
      {tur === 'bilgi' ? <Info size={18} /> : <AlertTriangle size={18} />}
      <div>{children}</div>
    </div>
  )
}

/** GET uç noktalarını sayfadan canlı çağırır. */
function Dene({ yol }: { yol: string }) {
  const [durum, setDurum] = useState<{ kod: number; sure: number; govde: string } | null>(null)
  const [calisiyor, setCalisiyor] = useState(false)

  async function gonder() {
    setCalisiyor(true)
    const baslangic = performance.now()
    try {
      const yanit = await fetch(yol)
      const metin = await yanit.text()
      let govde = metin
      try { govde = JSON.stringify(JSON.parse(metin), null, 2) } catch { /* JSON değil */ }
      const satirlar = govde.split('\n')
      if (satirlar.length > 60) govde = satirlar.slice(0, 60).join('\n') + `\n… (${satirlar.length - 60} satır daha)`
      setDurum({ kod: yanit.status, sure: Math.round(performance.now() - baslangic), govde })
    } catch (e) {
      setDurum({ kod: 0, sure: 0, govde: String(e) })
    } finally {
      setCalisiyor(false)
    }
  }

  return (
    <div className="dene">
      <div className="dene-ust">
        <span className="metod get">GET</span>
        <code style={{ fontSize: 13 }}>{yol}</code>
        {durum && (
          <span className="dene-durum" style={{ color: durum.kod >= 200 && durum.kod < 300 ? '#1f7a45' : '#b0304f' }}>
            {durum.kod || 'hata'} · {durum.sure} ms
          </span>
        )}
        <button className="dugme" onClick={gonder} disabled={calisiyor}><Play size={13} /> İsteği gönder</button>
      </div>
      {durum
        ? <Kod baslik="Yanıt" sekmeler={[{ ad: 'JSON', dil: 'json', kod: durum.govde }]} />
        : <div className="dene-bos">Bu uç noktayı çalışan sunucuya karşı denemek için “İsteği gönder”e bas.</div>}
    </div>
  )
}

/* =====================================================================
   İçerik
   ===================================================================== */

interface Bolum { id: string; baslik: string; metod?: 'GET' | 'POST' | 'PATCH' | 'DELETE' }
interface Grup { baslik: string; bolumler: Bolum[] }

const GRUPLAR: Grup[] = [
  { baslik: 'Başlarken', bolumler: [
    { id: 'giris', baslik: 'Giriş' },
    { id: 'hizli-baslangic', baslik: 'Hızlı başlangıç' },
    { id: 'kavramlar', baslik: 'Temel kavramlar' },
  ] },
  { baslik: 'API referansı', bolumler: [
    { id: 'tespit', baslik: 'Fotoğraf analiz et', metod: 'POST' },
    { id: 'gozlemler', baslik: 'Gözlemleri listele', metod: 'GET' },
    { id: 'gozlem-fotosu', baslik: 'Gözlem fotoğrafı', metod: 'GET' },
    { id: 'gozlem-konumu', baslik: 'Gözlem konumu', metod: 'PATCH' },
    { id: 'gozlem-defteri', baslik: 'Gözlem defteri', metod: 'GET' },
    { id: 'gozlem-csv', baslik: 'CSV dışa aktarma', metod: 'GET' },
    { id: 'gozlem-sil', baslik: 'Gözlem sil', metod: 'DELETE' },
    { id: 'turler', baslik: 'Türler', metod: 'GET' },
    { id: 'tur-dagilimi', baslik: 'Türün dağılımı', metod: 'GET' },
    { id: 'tur-bolgesi', baslik: 'Bölge kontrolü', metod: 'GET' },
    { id: 'karsilastir', baslik: 'Pay karşılaştırması', metod: 'POST' },
    { id: 'modeller', baslik: 'Modeller', metod: 'GET' },
    { id: 'model-egrisi', baslik: 'Eğitim eğrisi', metod: 'GET' },
    { id: 'ozet', baslik: 'Panel özeti', metod: 'GET' },
    { id: 'saglik', baslik: 'Sağlık kontrolü', metod: 'GET' },
  ] },
  { baslik: 'Başvuru', bolumler: [
    { id: 'veri-modelleri', baslik: 'Veri modelleri' },
    { id: 'hatalar', baslik: 'Hatalar' },
  ] },
  { baslik: 'Model', bolumler: [
    { id: 'model-karti', baslik: 'Model kartı' },
    { id: 'sinirlamalar', baslik: 'Bilinen sınırlamalar' },
    { id: 'gizlilik', baslik: 'Gizlilik' },
    { id: 'surumler', baslik: 'Sürüm notları' },
  ] },
]
const TUM_BOLUMLER = GRUPLAR.flatMap((g) => g.bolumler)

// Kızılgerdan fotoğrafının (F. C. Franklin, CC BY-SA 3.0) gerçek analiz sonucu
const TESPIT_YANITI = `{
  "id": 1,
  "olusturma": "2026-12-18T17:03:15+00:00",
  "cekim_tarihi": "2014-02-27T17:42:10",
  "enlem": null,
  "boylam": null,
  "model": "yolov10n",
  "guven_esigi": 0.25,
  "sure_ms": 85.9,
  "genislik": 1600,
  "yukseklik": 1280,
  "foto_url": "/api/gozlemler/1/foto",
  "tespitler": [
    {
      "sinif_id": 9,
      "guven": 0.9703,
      "x1": 397.8, "y1": 297.0, "x2": 1430.7, "y2": 1153.3,
      "tur": {
        "sinif_id": 9,
        "bilimsel_ad": "Erithacus rubecula",
        "turkce_ad": "Kızılgerdan",
        "ingilizce_ad": "European robin"
      }
    }
  ],
  "yeniden_analiz": false
}`

/* =====================================================================
   Sayfa
   ===================================================================== */

export function Dokuman({ git }: { git: (s: Sayfa) => void }) {
  const [aktif, setAktif] = useState('giris')
  const [arama, setArama] = useState('')
  const [altBasliklar, setAltBasliklar] = useState<{ id: string; metin: string }[]>([])
  const icerik = useRef<HTMLDivElement>(null)
  const { veri: modeller } = useVeri(api.modeller)

  function bolumeGit(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    history.replaceState(null, '', `#/dokuman/${id}`)
  }

  // Açılışta adresteki bölüme kaydır
  useEffect(() => {
    const id = window.location.hash.split('/')[2]
    if (id) setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }), 50)
    else window.scrollTo(0, 0)
  }, [])

  // Okunan bölüm: üst çubuğun hemen altına gelmiş son bölüm
  useEffect(() => {
    const bolumler = [...(icerik.current?.querySelectorAll<HTMLElement>('section[id]') ?? [])]
    const guncelle = () => {
      const sonGecen = bolumler.filter((b) => b.getBoundingClientRect().top <= 140).pop()
      setAktif(sonGecen?.id ?? bolumler[0]?.id ?? 'giris')
    }
    guncelle()
    window.addEventListener('scroll', guncelle, { passive: true })
    return () => window.removeEventListener('scroll', guncelle)
  }, [])

  // Sağ sütun: etkin bölümün alt başlıkları
  useEffect(() => {
    const basliklar = [...(document.getElementById(aktif)?.querySelectorAll('h3[id]') ?? [])]
    setAltBasliklar(basliklar.map((h) => ({ id: h.id, metin: h.textContent ?? '' })))
  }, [aktif])

  const filtreli = useMemo(() => {
    const a = arama.trim().toLocaleLowerCase('tr-TR')
    if (!a) return GRUPLAR
    return GRUPLAR.map((g) => ({ ...g, bolumler: g.bolumler.filter((b) => b.baslik.toLocaleLowerCase('tr-TR').includes(a)) }))
      .filter((g) => g.bolumler.length)
  }, [arama])

  const anaModeller = (modeller?.modeller ?? []).filter((m) => m.ana_model)

  return (
    <div className="dok">
      <header className="dok-ust">
        <button className="dok-logo" onClick={() => bolumeGit('giris')}>
          <img src="/favicon.svg" alt="" /> Sweet Bird <span>Dokümantasyon</span>
        </button>
        <span className="dok-surum">v0.4.0</span>
        <label className="arama">
          <Search size={15} />
          <input value={arama} onChange={(e) => setArama(e.target.value)} placeholder="Dokümanda ara" />
        </label>
        <a className="dok-ust-baglanti" href="/docs" target="_blank" rel="noreferrer"><Braces size={15} /> <span className="metin">API test arayüzü</span></a>
        <button className="dugme ikincil" onClick={() => git('genel')}><ArrowLeft size={15} /> <span className="metin">Panele dön</span></button>
      </header>

      <div className="dok-govde">
        <nav className="dok-gezinti" aria-label="Dokümantasyon bölümleri">
          {filtreli.map((g) => (
            <div className="dok-grup" key={g.baslik}>
              <div className="dok-grup-baslik">{g.baslik}</div>
              {g.bolumler.map((b) => (
                <button key={b.id} className={`dok-baglanti ${aktif === b.id ? 'aktif' : ''}`} onClick={() => bolumeGit(b.id)}>
                  {b.metod && <span className={`metod ${b.metod.toLowerCase()}`}>{b.metod}</span>}
                  {b.baslik}
                </button>
              ))}
            </div>
          ))}
          {filtreli.length === 0 && <p className="kart-alt" style={{ padding: '0 10px' }}>Eşleşen bölüm yok.</p>}
        </nav>

        <main className="dok-icerik" ref={icerik}>
          {/* ------------------------------------------------ Giriş */}
          <section id="giris">
            <div className="dok-ust-baslik">Başlarken</div>
            <h1>Sweet Bird API</h1>
            <p className="dok-giris">
              Sweet Bird, kuş fotoğraflarındaki türleri tespit eden bir vatandaş bilimi platformudur. COCO üzerinde önceden
              eğitilmiş YOLOv8n ve YOLOv10n modelleri, bölgesel 25 kuş türü için ek eğitimle uzmanlaştırılmıştır.
              Bu doküman, platformun REST API'sini, veri modellerini ve modellerin sınırlarını anlatır.
            </p>
            <div className="dok-kartlar">
              <button className="dok-kart" onClick={() => bolumeGit('hizli-baslangic')}>
                <span className="ikon" style={{ background: '#e2f3e7', color: '#2f9a5b' }}><Rocket size={17} /></span>
                <strong>Hızlı başlangıç</strong><span>İlk tespit isteğini bir dakikada gönder.</span>
              </button>
              <button className="dok-kart" onClick={() => bolumeGit('tespit')}>
                <span className="ikon" style={{ background: '#e1e9fd', color: '#2c55b8' }}><ScanSearch size={17} /></span>
                <strong>API referansı</strong><span>Tüm uç noktalar, parametreler ve yanıtlar.</span>
              </button>
              <button className="dok-kart" onClick={() => bolumeGit('model-karti')}>
                <span className="ikon" style={{ background: '#ece6fd', color: '#7a5ae0' }}><ShieldCheck size={17} /></span>
                <strong>Model kartı</strong><span>Eğitim, metrikler ve bilinen sınırlamalar.</span>
              </button>
            </div>
            <h3 id="temel-adres">Temel adres</h3>
            <p>Tüm uç noktalar <code>/api</code> önekiyle sunulur ve JSON döndürür. Şu an kimlik doğrulama gerekmez.</p>
            <Parametreler konum="Ortam" satirlar={[
              { ad: 'Lokal', tip: 'http://localhost:8000', aciklama: 'Geliştirme sunucusu (uvicorn).' },
              { ad: 'Canlı', tip: 'https://sweetbird.onrender.com', aciklama: 'Render (ücretsiz plan). 15 dk boşta kalınca uyur; ilk istek ~1 dk sürebilir.' },
            ]} />
          </section>

          {/* ------------------------------------------------ Hızlı başlangıç */}
          <section id="hizli-baslangic">
            <h2>Hızlı başlangıç</h2>
            <h3 id="kurulum">1. Sunucuyu başlat</h3>
            <Kod sekmeler={[{ ad: 'Terminal', dil: 'bash', kod:
`pip install -r backend/requirements.txt
python -m uvicorn app.main:app --app-dir backend --port 8000` }]} />
            <h3 id="ilk-istek">2. Bir fotoğraf gönder</h3>
            <p>Fotoğrafı <code>multipart/form-data</code> olarak <code>foto</code> alanında gönder. Yanıt, bulunan her kuş için tür, güven ve kutu içerir.</p>
            <Kod sekmeler={[
              { ad: 'cURL', dil: 'bash', kod:
`curl -X POST "http://localhost:8000/api/tespit" \\
  -F "foto=@kizilgerdan.jpg" \\
  -F "model=yolov8n" \\
  -F "guven=0.25"` },
              { ad: 'JavaScript', dil: 'js', kod:
`const form = new FormData()
form.append('foto', dosya)            // <input type="file"> içinden
form.append('model', 'yolov8n')
form.append('guven', '0.25')

const yanit = await fetch('/api/tespit', { method: 'POST', body: form })
const gozlem = await yanit.json()
console.log(gozlem.tespitler[0]?.tur.turkce_ad)` },
              { ad: 'Python', dil: 'python', kod:
`import requests

with open("kizilgerdan.jpg", "rb") as f:
    yanit = requests.post(
        "http://localhost:8000/api/tespit",
        files={"foto": f},
        data={"model": "yolov8n", "guven": 0.25},
    )

yanit.raise_for_status()
for t in yanit.json()["tespitler"]:
    print(t["tur"]["turkce_ad"], t["guven"])` },
            ]} />
            <h3 id="sonraki-adimlar">3. Sonucu yorumla</h3>
            <p>
              <code>guven</code> değeri %50'nin altındaysa sonucu bir gözlemcinin doğrulaması önerilir. Modellerin hangi durumlarda
              yanılabileceği <button className="dok-baglanti" style={{ display: 'inline', width: 'auto', padding: 0, color: '#2f9a5b', fontSize: 15 }} onClick={() => bolumeGit('sinirlamalar')}>Bilinen sınırlamalar</button> bölümünde anlatılır.
            </p>
          </section>

          {/* ------------------------------------------------ Kavramlar */}
          <section id="kavramlar">
            <h2>Temel kavramlar</h2>
            <h3 id="gozlem-kavrami">Gözlem</h3>
            <p>Analiz edilen bir fotoğraf. Aynı dosya tekrar gönderilirse yeni gözlem açılmaz; mevcut kayıt yeni model ve eşikle güncellenir (dosya içeriğinin SHA-256 özeti karşılaştırılır).</p>
            <h3 id="tespit-kavrami">Tespit</h3>
            <p>Fotoğrafta bulunan tek bir kuş: tür, güven (0–1) ve piksel cinsinden kutu (<code>x1, y1, x2, y2</code>). Bir gözlemde birden fazla tespit olabilir.</p>
            <h3 id="esik-kavrami">Güven eşiği</h3>
            <p>Modelin bir kutuyu raporlaması için gereken en düşük güven. Varsayılan <code>0.25</code>; düşürmek daha fazla ama daha az kesin sonuç verir.</p>
            <h3 id="m000-kavrami">Ana modeller ve pay deneyi</h3>
            <p>
              Tespitte kullanılan <b>m000</b> modelleri, eğitim kutularına dokunulmadan eğitilmiştir. Karşılaştırma için kutu
              alanı %5 ve %10 büyütülüp küçültülerek eğitilen <b>pay modelleri</b> yalnızca analiz amacıyla tutulur ve API'de tespit için kullanılamaz.
            </p>
          </section>

          {/* ------------------------------------------------ POST /api/tespit */}
          <section id="tespit">
            <div className="dok-ust-baslik">API referansı</div>
            <h2>Fotoğraf analiz et</h2>
            <UcNokta metod="POST" yol="/api/tespit" />
            <p>Bir fotoğraftaki kuşları tespit eder, sonucu gözlem olarak kaydeder ve döndürür. İlk istek modeli belleğe yüklediği için birkaç saniye sürebilir.</p>
            <h3 id="tespit-govde">İstek gövdesi</h3>
            <Parametreler satirlar={[
              { ad: 'foto', tip: 'file', zorunlu: true, aciklama: 'JPEG veya PNG görüntü, en fazla 10 MB.' },
              { ad: 'model', tip: 'string', aciklama: <><code>yolov8n</code> (varsayılan) veya <code>yolov10n</code>.</> },
              { ad: 'guven', tip: 'number', aciklama: <>Güven eşiği, <code>0.05</code>–<code>0.95</code> arası. Varsayılan <code>0.25</code>.</> },
            ]} />
            <h3 id="tespit-yanit">Yanıt</h3>
            <p>Bir <code>Gozlem</code> nesnesi ve fotoğrafın daha önce analiz edilip edilmediğini belirten <code>yeniden_analiz</code> alanı.</p>
            <Kod baslik="200 OK · kızılgerdan fotoğrafının gerçek sonucu" sekmeler={[{ ad: 'JSON', dil: 'json', kod: TESPIT_YANITI }]} />
            <Not tur="bilgi"><p>Kutular, sunucuda saklanan (en uzun kenarı 1600 piksele küçültülmüş) fotoğrafın koordinatlarındadır; <code>genislik</code> ve <code>yukseklik</code> bu fotoğrafın boyutudur.</p></Not>
          </section>

          {/* ------------------------------------------------ GET /api/gozlemler */}
          <section id="gozlemler">
            <h2>Gözlemleri listele</h2>
            <UcNokta metod="GET" yol="/api/gozlemler" />
            <p>En yeniden eskiye doğru gözlemleri tespitleriyle birlikte döndürür.</p>
            <Parametreler konum="Sorgu" satirlar={[
              { ad: 'adet', tip: 'integer', aciklama: <>Döndürülecek kayıt sayısı, <code>1</code>–<code>100</code>. Varsayılan <code>20</code>.</> },
            ]} />
            <Dene yol="/api/gozlemler?adet=3" />
          </section>

          <section id="gozlem-fotosu">
            <h2>Gözlem fotoğrafı</h2>
            <UcNokta metod="GET" yol="/api/gozlemler/{id}/foto" />
            <p>Gözlemin EXIF bilgileri silinmiş JPEG kopyasını döndürür (<code>image/jpeg</code>). Gözlem yoksa <code>404</code>.</p>
          </section>

          <section id="gozlem-konumu">
            <h2>Gözlem konumu</h2>
            <UcNokta metod="PATCH" yol="/api/gozlemler/{id}/konum" />
            <p>Fotoğrafta GPS bilgisi yoksa kullanıcının haritada işaretlediği konumu gözleme kaydeder ve güncel <code>Gozlem</code>’i döndürür.</p>
            <Kod sekmeler={[{ ad: 'cURL', dil: 'bash', kod:
`curl -X PATCH "http://localhost:8000/api/gozlemler/14/konum" \\
  -H "Content-Type: application/json" \\
  -d '{"enlem": 41.9028, "boylam": 12.4964}'` }]} />
          </section>

          <section id="gozlem-defteri">
            <h2>Gözlem defteri</h2>
            <UcNokta metod="GET" yol="/api/gozlem-defteri" />
            <p>Gözlem Defteri sayfasının kaynağı: sayfalı gözlem listesi ve filtreye uyan toplam kayıt sayısı (<code>{'{toplam, gozlemler}'}</code>).</p>
            <Parametreler konum="Sorgu" satirlar={[
              { ad: 'adet', tip: 'integer', aciklama: <>Sayfa boyu, <code>1</code>–<code>100</code>. Varsayılan <code>24</code>.</> },
              { ad: 'atla', tip: 'integer', aciklama: <>Atlanacak kayıt sayısı (sayfalama). Varsayılan <code>0</code>.</> },
              { ad: 'sinif_id', tip: 'integer', aciklama: <>Yalnızca bu türün tespit edildiği gözlemler. Tür yoksa <code>404</code>.</> },
            ]} />
            <Dene yol="/api/gozlem-defteri?adet=2" />
          </section>

          <section id="gozlem-csv">
            <h2>CSV dışa aktarma</h2>
            <UcNokta metod="GET" yol="/api/gozlemler.csv" />
            <p>Bütün gözlemleri iNaturalist’in toplu içe aktarma sütunlarıyla (<code>Species name</code>, <code>Date</code>, <code>Latitude</code>, <code>Longitude</code>, <code>Description</code>, <code>Tags</code>) indirir; ek olarak Türkçe ad, güven, model ve gözlem numarası sütunları vardır. Her gözlem için en yüksek güvenli tespit kullanılır, tespiti olmayan gözlemler atlanır. Dosya Excel’de doğru açılsın diye UTF-8 BOM ile başlar.</p>
          </section>

          <section id="gozlem-sil">
            <h2>Gözlem sil</h2>
            <UcNokta metod="DELETE" yol="/api/gozlemler/{id}" />
            <p>Gözlemi, tespitlerini ve sunucuda saklanan fotoğraf kopyasını kalıcı olarak siler. Başarılıysa <code>204 No Content</code>, gözlem yoksa <code>404</code>. Geri alınamaz; arayüz silmeden önce onay ister.</p>
            <Kod sekmeler={[{ ad: 'cURL', dil: 'bash', kod: `curl -X DELETE "http://localhost:8000/api/gozlemler/14"` }]} />
          </section>

          {/* ------------------------------------------------ GET /api/turler */}
          <section id="turler">
            <h2>Türler</h2>
            <UcNokta metod="GET" yol="/api/turler" />
            <p>Modellerin tanıdığı 25 türü; kayıtlı tespit sayısı ve <code>inat</code> alanıyla döndürür. <code>inat</code>; iNaturalist takson kimliğini (<code>inat_id</code>), aynı türün GBIF kimliğini (<code>gbif_key</code>), iNaturalist’teki araştırma düzeyi gözlem sayısını (<code>dunya</code>) ve lisansıyla birlikte bir tür fotoğrafını (<code>foto.url</code>, <code>foto.lisans</code>, <code>foto.atif</code>) içerir.</p>
            <Not tur="bilgi"><p>iNaturalist bazı türleri farklı adla tutar: <em>Troglodytes troglodytes</em> orada <em>Nannus troglodytes</em> olarak geçer. Eşleştirme <code>backend/app/data/tur_inat.json</code> dosyasındadır.</p></Not>
            <Dene yol="/api/turler" />
          </section>

          <section id="tur-dagilimi">
            <h2>Türün dağılımı</h2>
            <UcNokta metod="GET" yol="/api/turler/{sinif_id}/dagilim" />
            <p>Türün en çok görüldüğü ülkeleri ve şehirleri/ilçeleri iki ayrı sıralamayla döndürür: <code>sayi</code> (en çok gözlem) ve <code>pay</code> (yerdeki kuş gözlemlerinin en büyük kısmını oluşturduğu yerler). Ülke ya da şehir listesi sabit değildir; her tür için veriden çıkar.</p>
            <Parametreler konum="Satır" satirlar={[
              { ad: 'kod', tip: 'string', aciklama: <>Ülkede ISO 3166 kodu (<code>IT</code>); şehir/ilçede GADM kimliği (<code>ITA.5.4_1</code>).</> },
              { ad: 'ad · bolge · ulke', tip: 'string', aciklama: 'Yalnızca şehir/ilçe satırlarında: GADM adı, bağlı olduğu il/eyalet ve ülkenin ISO kodu.' },
              { ad: 'sayi', tip: 'integer', aciklama: 'Yerde türün araştırma düzeyi gözlem sayısı.' },
              { ad: 'toplam_kus', tip: 'integer', aciklama: 'Yerdeki tüm kuş (Aves) gözlemleri.' },
              { ad: 'oran', tip: 'number', aciklama: <><code>sayi / toplam_kus</code>; 0–1 arası.</> },
            ]} />
            <Dene yol="/api/turler/9/dagilim" />
            <Not tur="bilgi"><p>Ham sayı gözlemcinin çok olduğu yerleri öne çıkarır (ABD, Birleşik Krallık). Pay sıralaması bunu düzeltir, ama birkaç kayıtlı bir yerde %50 gibi yanıltıcı oranlar çıkabilir. Bu yüzden pay listesine yalnızca en az 10.000 (ülke) ya da 1.000 (şehir/ilçe) kuş gözlemi olan yerler girer (<code>esik</code>).</p></Not>
            <Not tur="bilgi"><p>Sayımlar, iNaturalist’in GBIF’te yayımladığı açık lisanslı araştırma düzeyi gözlemlerden yapılır; iNaturalist’in kendi API’si yer bazında gruplama yapamaz. Bu kopyada iNaturalist’teki gözlemlerin yaklaşık %80’i bulunur. Şehir/ilçe birimi GADM’nin 2. düzeyidir: İtalya’da il (provincia), Türkiye’de ilçe, ABD’de county.</p></Not>
          </section>

          <section id="tur-bolgesi">
            <h2>Bölge kontrolü</h2>
            <UcNokta metod="GET" yol="/api/turler/{sinif_id}/bolge" />
            <p>Noktanın düştüğü şehir/ilçe, il/bölge ve ülkeyi bulur (GBIF ters coğrafi kodlama, GADM). Her biri için türün kuş gözlemleri içindeki payını, sırasını (<code>sira</code>) ve yerdeki kuş türü sayısını (<code>tur_sayisi</code>) <code>yerler</code> dizisinde, en dardan en genişe döndürür. Ayrıca noktanın çevresindeki gözlem sayısını (<code>cevre_kayit</code>) verir. Arayüz, pay cümlesi için en az <code>esik</code> (100) kuş gözlemi olan en dar birimi seçer. Sonuçlar sunucuda önbelleğe alınır.</p>
            <Parametreler konum="Sorgu" satirlar={[
              { ad: 'enlem', tip: 'number', zorunlu: true, aciklama: '−90 ile 90 arası.' },
              { ad: 'boylam', tip: 'number', zorunlu: true, aciklama: '−180 ile 180 arası.' },
              { ad: 'yaricap_km', tip: 'integer', aciklama: <>Arama yarıçapı, <code>5</code>–<code>500</code>. Varsayılan <code>50</code>.</> },
            ]} />
            <Parametreler konum="durum" satirlar={[
              { ad: 'bolgede', tip: '≥ 50 kayıt', aciklama: 'Çevrede yaygın görülen bir tür; tespit bölgeyle uyumlu.' },
              { ad: 'seyrek', tip: '1–49 kayıt', aciklama: 'Az kayıt; doğrulama önerilir.' },
              { ad: 'kayit_yok', tip: '0 kayıt', aciklama: 'Beklenmeyen tür: model yanılıyor olabilir ya da nadir bir gözlem.' },
              { ad: 'bilinmiyor', tip: '—', aciklama: 'iNaturalist’e ulaşılamadı.' },
            ]} />
            <Dene yol="/api/turler/0/bolge?enlem=40.85&boylam=14.27" />
            <Not tur="uyari"><p>Kayıt azlığı türün orada yaşamadığını kanıtlamaz; çoğu zaman o bölgede az gözlemci olduğunu gösterir. Örneğin Elazığ ilinde iNaturalist’te toplam yalnızca 250 kadar kuş gözlemi vardır; bu kadar küçük bir örneklemde her tür seyrek görünür.</p></Not>
          </section>

          <section id="karsilastir">
            <h2>Pay karşılaştırması</h2>
            <UcNokta metod="POST" yol="/api/karsilastir" />
            <p>Aynı fotoğrafı ana (m000) model ve dört pay modeliyle (−%10, −%5, +%5, +%10) çalıştırır; her modelin en güvenli kutusunu ana modelin kutusuyla alan oranı ve IoU üzerinden karşılaştırır. Sonuç kaydedilmez. Eğitim Laboratuvarı sayfası bu uç noktayı kullanır.</p>
            <Parametreler satirlar={[
              { ad: 'foto', tip: 'file', zorunlu: true, aciklama: 'JPEG veya PNG görüntü, en fazla 10 MB.' },
              { ad: 'mimari', tip: 'string', aciklama: <><code>yolov8n</code> (varsayılan) veya <code>yolov10n</code>.</> },
              { ad: 'guven', tip: 'number', aciklama: <>Güven eşiği. Varsayılan <code>0.25</code>.</> },
            ]} />
            <Kod baslik="200 OK · kızılgerdan, YOLOv10n (kısaltılmış)" sekmeler={[{ ad: 'JSON', dil: 'json', kod:
`{
  "mimari": "yolov10n",
  "genislik": 1600, "yukseklik": 1280,
  "sonuclar": [
    { "model_id": "yolov10n-eksi10", "pay": -10, "alan_orani": 0.9071, "iou": 0.9071, "en_iyi": { "guven": 0.9661, … } },
    { "model_id": "yolov10n-m000",   "pay": 0,   "alan_orani": 1.0,    "iou": 1.0,    "en_iyi": { "guven": 0.9703, … } },
    { "model_id": "yolov10n-arti10", "pay": 10,  "alan_orani": 1.1093, "iou": 0.9015, "en_iyi": { "guven": 0.9551, … } }
  ]
}` }]} />
          </section>

          {/* ------------------------------------------------ GET /api/modeller */}
          <section id="modeller">
            <h2>Modeller</h2>
            <UcNokta metod="GET" yol="/api/modeller" />
            <p>On modelin (iki ana, sekiz pay modeli) doğrulama metriklerini ve paya göre düzenlenmiş pay deneyini döndürür. Metrikler, modellerin <code>.pt</code> dosyalarına eğitim sırasında yazılan değerlerdir.</p>
            <Dene yol="/api/modeller" />
          </section>

          <section id="model-egrisi">
            <h2>Eğitim eğrisi</h2>
            <UcNokta metod="GET" yol="/api/modeller/{model_id}/egri" />
            <p>Bir modelin 150 epoch boyunca <code>map50</code>, <code>map50_95</code>, <code>precision</code>, <code>recall</code> ve <code>val_box_loss</code> değerleri.</p>
            <Parametreler konum="Yol" satirlar={[
              { ad: 'model_id', tip: 'string', zorunlu: true, aciklama: <>Örn. <code>yolov8n-m000</code>, <code>yolov10n-arti5</code>, <code>yolov8n-eksi10</code>.</> },
            ]} />
            <Dene yol="/api/modeller/yolov8n-m000/egri" />
          </section>

          {/* ------------------------------------------------ GET /api/ozet */}
          <section id="ozet">
            <h2>Panel özeti</h2>
            <UcNokta metod="GET" yol="/api/ozet" />
            <p>Genel Bakış sayfasının tek istekte ihtiyaç duyduğu veriler: ana model ve eğrisi, pay deneyi, gözlem istatistikleri (son 14 günlük seri dahil) ve son 40 gözlem.</p>
            <Dene yol="/api/ozet" />
          </section>

          <section id="saglik">
            <h2>Sağlık kontrolü</h2>
            <UcNokta metod="GET" yol="/api/saglik" />
            <p>Sunucu ayaktaysa <code>{'{"durum": "ok"}'}</code> döner. Barındırma platformlarının sağlık denetimi için kullanılır.</p>
            <Dene yol="/api/saglik" />
          </section>

          {/* ------------------------------------------------ Veri modelleri */}
          <section id="veri-modelleri">
            <div className="dok-ust-baslik">Başvuru</div>
            <h2>Veri modelleri</h2>
            <h3 id="model-tur">Tur</h3>
            <Parametreler satirlar={[
              { ad: 'sinif_id', tip: 'integer', aciklama: 'Modeldeki sınıf numarası (0–24).' },
              { ad: 'bilimsel_ad', tip: 'string', aciklama: 'Latince ad, ör. Erithacus rubecula.' },
              { ad: 'turkce_ad', tip: 'string', aciklama: 'Türkçe ad.' },
              { ad: 'ingilizce_ad', tip: 'string', aciklama: 'İngilizce ad.' },
              { ad: 'tespit_sayisi', tip: 'integer', aciklama: <>Yalnızca <code>/api/turler</code> yanıtında.</> },
            ]} />
            <h3 id="model-tespit">Tespit</h3>
            <Parametreler satirlar={[
              { ad: 'sinif_id', tip: 'integer', aciklama: 'Tespit edilen türün sınıf numarası.' },
              { ad: 'guven', tip: 'number', aciklama: 'Model güveni, 0–1.' },
              { ad: 'x1, y1, x2, y2', tip: 'number', aciklama: 'Kutunun sol-üst ve sağ-alt köşesi (piksel).' },
              { ad: 'tur', tip: 'Tur', aciklama: 'Türün adları.' },
            ]} />
            <h3 id="model-gozlem">Gozlem</h3>
            <Parametreler satirlar={[
              { ad: 'id', tip: 'integer', aciklama: 'Gözlem numarası.' },
              { ad: 'olusturma', tip: 'string (ISO 8601)', aciklama: 'İlk analiz zamanı (UTC).' },
              { ad: 'cekim_tarihi', tip: 'string | null', aciklama: 'Fotoğrafın EXIF çekim tarihi.' },
              { ad: 'enlem, boylam', tip: 'number | null', aciklama: 'EXIF GPS konumu; fotoğrafta yoksa null.' },
              { ad: 'model', tip: 'string', aciklama: 'Son analizde kullanılan model.' },
              { ad: 'guven_esigi', tip: 'number', aciklama: 'Son analizdeki eşik.' },
              { ad: 'sure_ms', tip: 'number', aciklama: 'Modelin çıkarım süresi (ms).' },
              { ad: 'genislik, yukseklik', tip: 'integer', aciklama: 'Saklanan fotoğrafın boyutu.' },
              { ad: 'foto_url', tip: 'string', aciklama: 'EXIF’siz fotoğrafın adresi.' },
              { ad: 'tespitler', tip: 'Tespit[]', aciklama: 'Güvene göre azalan sırada.' },
            ]} />
          </section>

          {/* ------------------------------------------------ Hatalar */}
          <section id="hatalar">
            <h2>Hatalar</h2>
            <p>Hatalarda uygun HTTP durum kodu ve Türkçe açıklama içeren bir <code>detail</code> alanı döner.</p>
            <Kod baslik="400 Bad Request" sekmeler={[{ ad: 'JSON', dil: 'json', kod: `{\n  "detail": "Geçersiz model. Seçenekler: yolov8n, yolov10n"\n}` }]} />
            <Parametreler konum="Kod" satirlar={[
              { ad: '400', tip: 'Bad Request', aciklama: 'Geçersiz model adı veya aralık dışı güven eşiği.' },
              { ad: '404', tip: 'Not Found', aciklama: 'Gözlem, fotoğraf veya model bulunamadı.' },
              { ad: '413', tip: 'Payload Too Large', aciklama: 'Dosya 10 MB’tan büyük.' },
              { ad: '415', tip: 'Unsupported Media Type', aciklama: 'Dosya görüntü değil veya açılamıyor.' },
              { ad: '422', tip: 'Unprocessable Entity', aciklama: <>Zorunlu alan eksik (ör. <code>foto</code>). Bu durumda <code>detail</code> bir liste olur.</> },
            ]} />
          </section>

          {/* ------------------------------------------------ Model kartı */}
          <section id="model-karti">
            <div className="dok-ust-baslik">Model</div>
            <h2>Model kartı</h2>
            <p>Model kartı; modellerin ne için yapıldığını, nasıl eğitildiğini ve ne kadar iyi çalıştığını tek yerde özetler.</p>
            <h3 id="kart-amac">Amaç</h3>
            <p>Hobi olarak kuş fotoğrafı çekenlere tür önerisi sunmak ve iNaturalist gibi vatandaş bilimi platformlarına tür etiketli veri sağlamak. Sonuçlar, özellikle düşük güvenli olanlar, bir gözlemcinin doğrulamasıyla kullanılmalıdır.</p>
            <h3 id="kart-egitim">Eğitim</h3>
            <ul>
              <li><b>Mimari:</b> YOLOv8n ve YOLOv10n (Ultralytics 8.4.171), COCO üzerinde önceden eğitilmiş.</li>
              <li><b>İnce ayar:</b> 25 bölgesel kuş türü · 150 epoch · 640 px · batch 16 · tohum 0.</li>
              <li><b>Bölgesel öncelik:</b> Tür seçimi, Nature Scientific Reports'taki gözlem çalışmalarından alınan tür sayımlarına dayanır.</li>
            </ul>
            <h3 id="kart-metrikler">Metrikler</h3>
            <table className="param-tablosu">
              <thead><tr><th>Model</th><th>Precision</th><th>Recall</th><th>mAP50</th><th>mAP50-95</th></tr></thead>
              <tbody>
                {anaModeller.map((m) => (
                  <tr key={m.id}>
                    <td><span className="ad">{modelAdi(m.mimari)} · m000</span></td>
                    <td>%{yuzde(m.metrikler.precision)}</td><td>%{yuzde(m.metrikler.recall)}</td>
                    <td>%{yuzde(m.metrikler.map50)}</td><td><b>%{yuzde(m.metrikler.map50_95)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h3 id="kart-pay">Pay deneyi</h3>
            <p>Eğitim kutularının alanı değiştirildiğinde kuşu bulma oranı neredeyse aynı kalırken kutu hassasiyeti düşer:</p>
            <table className="param-tablosu">
              <thead><tr><th>Pay</th>{Object.keys(modeller?.pay_deneyi ?? {}).map((m) => <th key={m}>{modelAdi(m)} mAP50-95</th>)}</tr></thead>
              <tbody>
                {[-10, -5, 0, 5, 10].map((p) => (
                  <tr key={p}>
                    <td><span className="ad">{payEtiketi(p)}</span></td>
                    {Object.entries(modeller?.pay_deneyi ?? {}).map(([m, n]) => {
                      const nokta = n.find((x) => x.pay === p)
                      return <td key={m}>{p === 0 ? <b>%{yuzde(nokta?.map50_95)}</b> : `%${yuzde(nokta?.map50_95)}`}</td>
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <Not tur="uyari"><p>Her model kendi (aynı payla değiştirilmiş) doğrulama setinde ölçüldü. Tamamen adil bir karşılaştırma için hepsinin m000 doğrulama setinde yeniden değerlendirilmesi gerekir.</p></Not>
            <h3 id="kart-lab">Aynı fotoğrafta canlı karşılaştırma</h3>
            <p>
              Pay modelleri eğitildikleri hatayı tahmine taşır: kızılgerdan fotoğrafında YOLOv10n +%10 modeli kutuyu
              ana modele göre %10,9 büyük, −%10 modeli %9,3 küçük çizdi (IoU 0,902 ve 0,907). Güvenleri ise ana modelle
              neredeyse aynı kaldı (%95,5 ve %96,6’ya karşı %97,0); yani hata güven skorundan fark edilemiyor.
            </p>
          </section>

          {/* ------------------------------------------------ Sınırlamalar */}
          <section id="sinirlamalar">
            <h2>Bilinen sınırlamalar</h2>
            <p>Aşağıdaki örnekler, platformda gerçekten analiz edilmiş fotoğraflardan alınmıştır.</p>

            <h3 id="kapali-kume">Kapalı küme: model “bilmiyorum” diyemez</h3>
            <p>Modeller yalnızca 25 sınıf arasından seçim yapar. Listede olmayan bir kuş, ya da listedeki bir türün eğitimde görülmemiş bir görünümü, en çok benzeyen sınıfa atanır.</p>
            <div className="sinir-karti">
              <div className="gorsel" style={{ background: 'linear-gradient(160deg, #fdf0f2, #f2f3f0)', color: '#b0304f' }}><Bird size={34} strokeWidth={1.4} /></div>
              <div>
                <div className="ok-satiri"><b>Beyaz evcil güvercin</b> → <span className="cip kirmizi">Sarı bacaklı martı</span></div>
                <p style={{ margin: 0, fontSize: 14 }}>Evcil güvercinler de <i>Columba livia</i>'dır, ama eğitim verisindeki kaya güvercinleri gri renklidir. 25 tür içinde iri ve büyük ölçüde beyaz olan tek kuş martı olduğu için model renge dayanarak martıyı seçer. YOLOv8n %57,9, YOLOv10n %87,6 güven verdi.</p>
              </div>
            </div>
            <div className="sinir-karti">
              <div className="gorsel" style={{ background: 'linear-gradient(160deg, #fdf5e2, #eef3e6)', color: '#95640a' }}><Feather size={34} strokeWidth={1.4} /></div>
              <div>
                <div className="ok-satiri"><b>Benekli kanatlı güvercin</b> → <span className="cip sari">Kaya güvercini</span></div>
                <p style={{ margin: 0, fontSize: 14 }}>Fotoğraftaki kuş büyük olasılıkla Güney Amerika'ya özgü <i>Patagioenas maculosa</i>; 25 türün hiçbiri değil. Model en yakın sınıf olan kaya güvercinini %97,5 güvenle seçti. Tür yanlış, ama “güvercin” olarak yorum doğru yönde.</p>
              </div>
            </div>

            <h3 id="kalibrasyon">Güven skorları kalibre değil</h3>
            <p>Yüksek güven her zaman doğru demek değildir: beyaz güvercin örneğinde YOLOv10n yanlış sonuca %87,6 güven verdi. İki modelin farklı sonuç vermesi ya da güvenin %50'nin altında kalması doğrulama gerektiğinin iyi bir işaretidir.</p>

            <h3 id="kus-olmayan">Kuş olmayan fotoğraflar</h3>
            <p>Modeller yalnızca kuşlarla eğitildi. Kuş içermeyen bir sokak fotoğrafında YOLOv8n, %30–36 güvenle iki yanlış kuş tespiti yaptı. Bu yüzden düşük güvenli sonuçlar arayüzde kesikli çerçeveyle işaretlenir.</p>

            <h3 id="iyilestirme">İyileştirme yönleri</h3>
            <ul>
              <li>Veri setine evcil güvercin ırkları, lösistik (beyazlaşmış) bireyler ve yavru tüyleri eklemek.</li>
              <li>“Bilinmeyen kuş” sınıfı veya düşük güvende sonucu reddeden bir eşik ile açık küme davranışı kazandırmak.</li>
              <li>Güven skorlarını sıcaklık ölçekleme (temperature scaling) ile kalibre etmek.</li>
              <li>Konum ve mevsim bilgisiyle bölgede görülmesi beklenmeyen türlerin olasılığını düşürmek.</li>
            </ul>
          </section>

          {/* ------------------------------------------------ Gizlilik */}
          <section id="gizlilik">
            <h2>Gizlilik</h2>
            <p>Yüklenen fotoğrafın EXIF bilgisinden çekim tarihi ve GPS konumu okunur ve yalnızca gözlem kaydına yazılır. Sunucuda saklanan fotoğraf EXIF’siz olarak yeniden kaydedilir; böylece paylaşılan fotoğraflardan kullanıcının ev konumu gibi bilgiler sızmaz. Saklanan kopyanın en uzun kenarı 1600 pikseldir.</p>
            <Not tur="bilgi"><p>İleriki sürümlerde nesli tehlike altındaki türlerin konumlarının, yuva yağmasını önlemek için yaklaşık 10 km'lik hücrelere bulanıklaştırılması planlanmaktadır.</p></Not>
          </section>

          {/* ------------------------------------------------ Sürümler */}
          <section id="surumler">
            <h2>Sürüm notları</h2>
            <h3 id="v040">v0.4.0 · 20 Aralık 2026</h3>
            <ul>
              <li>Gözlem Defteri sayfası: bütün gözlemler fotoğraf, tür, güven, tarih ve konumla; türe göre filtre ve sayfalama.</li>
              <li>CSV dışa aktarma (iNaturalist içe aktarma sütunları) ve onaylı gözlem silme.</li>
              <li>Telefonda “Kamerayla çek”: Tespit sayfası arka kamerayı doğrudan açar.</li>
              <li>Arayüz: kısa ekranlarda kenar menüsü sığar, telefonda menü tek satırda kayar, harita ve dokümantasyon dar ekrana uyar.</li>
              <li>Yeni uç noktalar: <code>GET /api/gozlem-defteri</code>, <code>GET /api/gozlemler.csv</code>, <code>DELETE /api/gozlemler/{'{id}'}</code>.</li>
            </ul>
            <h3 id="v030">v0.3.0 · 18 Aralık 2026</h3>
            <ul>
              <li>Dağılım verisi iNaturalist araştırma düzeyi gözlemlerinden: türün en çok görüldüğü ülkeler ve şehirler/ilçeler, sabit bir ülke ya da şehir listesi olmadan.</li>
              <li>İki sıralama: en çok gözlem ve kuş gözlemleri içindeki en yüksek pay (en az 1.000 / 10.000 kuş gözlemi şartıyla).</li>
              <li>Kendi çizdiğimiz, yüksek çözünürlüklü ısı haritası (Gauss çekirdeğiyle yoğunluk): tek renk ölçeği (kırmızı = görünen alandaki en yoğun hücreler) ve az gözlemli hücreleri ortalamaya çeken pay modu.</li>
              <li>Konum kararı ilçe → il → ülke düzeyinde: “Napoli: kuş gözlemlerinin %15,4 kadarı kaya güvercini · 1. sırada”.</li>
              <li>Yeni uç nokta: <code>GET /api/turler/{'{id}'}/dagilim</code>. <code>/bolge</code> artık <code>yerler</code> dizisi döndürür.</li>
            </ul>
            <h3 id="v020">v0.2.0 · 18 Aralık 2026</h3>
            <ul>
              <li>Tespit sonucunun altında türün yayılış haritası ve “bölgenin türü mü?” kontrolü; konumsuz fotoğraflar için haritada konum işaretleme.</li>
              <li>Eğitim Laboratuvarı: pay modelleriyle aynı fotoğrafta canlı karşılaştırma ve IoU oyun alanı.</li>
              <li>Yeni uç noktalar: <code>POST /api/karsilastir</code>, <code>GET /api/turler/{'{id}'}/bolge</code>, <code>PATCH /api/gozlemler/{'{id}'}/konum</code>.</li>
            </ul>
            <h3 id="v011">v0.1.1 · 18 Aralık 2026</h3>
            <ul>
              <li>Aynı fotoğraf yeniden analiz edildiğinde yeni gözlem açılmıyor, mevcut kayıt güncelleniyor.</li>
              <li>Genel Bakış'ta gerçek fotoğraf ve cam görünümlü kuş; bugünkü gözlemler çizelgesi ve öne çıkanlar.</li>
              <li>Bu dokümantasyon.</li>
            </ul>
            <h3 id="v010">v0.1.0 · 18 Aralık 2026</h3>
            <ul>
              <li>İlk sürüm: tespit, tür kataloğu, model metrikleri ve pay deneyi, gözlem geçmişi.</li>
            </ul>
            <p className="kart-alt">{sayi(TUM_BOLUMLER.length)} bölüm · Sweet Bird</p>
          </section>
        </main>

        <aside className="dok-icindekiler" aria-label="Bu bölümde">
          {altBasliklar.length > 0 && <div className="baslik">Bu bölümde</div>}
          {altBasliklar.map((b) => (
            <button key={b.id} onClick={() => document.getElementById(b.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
              {b.metin}
            </button>
          ))}
        </aside>
      </div>
    </div>
  )
}
