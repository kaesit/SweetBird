import { useEffect, useState } from 'react'
import { ArrowUpRight, Bird, BookOpenText, BrainCircuit, Braces, FlaskConical, House, NotebookPen, ScanSearch, Search, Share2 } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { api } from './api'
import { Defter } from './pages/Defter'
import { Dokuman } from './pages/Dokuman'
import { GenelBakis } from './pages/GenelBakis'
import { Laboratuvar } from './pages/Laboratuvar'
import { Modeller } from './pages/Modeller'
import { Tespit } from './pages/Tespit'
import { Turler } from './pages/Turler'
import { modelAdi, useVeri, yuzde } from './yardimcilar'

export type Sayfa = 'genel' | 'tespit' | 'defter' | 'turler' | 'modeller' | 'lab' | 'dokuman'

/**
 * Uygulama kabuğu: menü + seçili sayfa (sunum katmanı).
 *
 * Sayfalar birbirini içe aktarmaz; geçiş gerekiyorsa bu bileşen onlara bir işlev verir (git, fotografEkle).
 * Böylece bir sayfa diğerlerini etkilemeden değiştirilebilir. Birkaç sayfa için adresin # bölümü yeterli
 * olduğundan yönlendirme kütüphanesi eklenmedi (KISS).
 */
const MENU: { sayfa: Sayfa; ad: string; ikon: LucideIcon }[] = [
  { sayfa: 'genel', ad: 'Genel Bakış', ikon: House },
  { sayfa: 'tespit', ad: 'Tespit', ikon: ScanSearch },
  { sayfa: 'defter', ad: 'Gözlem Defteri', ikon: NotebookPen },
  { sayfa: 'turler', ad: 'Türler', ikon: Bird },
  { sayfa: 'modeller', ad: 'Modeller', ikon: BrainCircuit },
  { sayfa: 'lab', ad: 'Eğitim Laboratuvarı', ikon: FlaskConical },
]
const SAYFALAR: Sayfa[] = [...MENU.map((m) => m.sayfa), 'dokuman']

/** Adres: #/sayfa veya #/sayfa/bolum (dokümantasyonda bölüm bağlantıları için) */
function adrestekiSayfa(): Sayfa {
  const s = window.location.hash.replace(/^#\//, '').split('/')[0] as Sayfa
  return SAYFALAR.includes(s) ? s : 'genel'
}

export default function App() {
  const [sayfa, setSayfa] = useState<Sayfa>(adrestekiSayfa)
  const [arama, setArama] = useState('')
  const { veri: modeller } = useVeri(api.modeller)
  const anaModel = modeller?.modeller.find((m) => m.ana_model && m.mimari === modeller.varsayilan)

  // Observer mantığı: tarayıcı (subject) adres değişince abone olan işlevi çağırır. Dönen işlev aboneliği
  // bırakır; bırakılmazsa bileşen kaldırıldıktan sonra da çağrılmaya devam ederdi.
  useEffect(() => {
    const dinle = () => setSayfa(adrestekiSayfa())
    window.addEventListener('hashchange', dinle)
    return () => window.removeEventListener('hashchange', dinle)
  }, [])

  function git(s: Sayfa) {
    window.location.hash = `/${s}`
    setSayfa(s)
    window.scrollTo(0, 0)
  }

  // Dokümantasyonun kendi tam ekran yerleşimi var
  if (sayfa === 'dokuman') return <Dokuman git={git} />

  return (
    <div className="uygulama">
      <nav className="kenar-cubugu" aria-label="Ana menü">
        <div className="logo">
          <img src="/favicon.svg" alt="" />
          <div>Sweet Bird<small>Kuş gözlem platformu</small></div>
        </div>

        <form className="arama" onSubmit={(e) => { e.preventDefault(); git('turler') }}>
          <Search size={15} />
          <input value={arama} onChange={(e) => setArama(e.target.value)} placeholder="Tür ara" aria-label="Tür ara" />
          <kbd>↵</kbd>
        </form>

        {MENU.map(({ sayfa: s, ad, ikon: Ikon }) => (
          <button key={s} className={`menu-ogesi ${sayfa === s ? 'aktif' : ''}`} onClick={() => git(s)}
            aria-current={sayfa === s ? 'page' : undefined}>
            <Ikon size={18} strokeWidth={1.7} /> {ad}
          </button>
        ))}

        <div className="menu-baslik">Araçlar</div>
        <button className="menu-ogesi" onClick={() => git('dokuman')}>
          <BookOpenText size={18} strokeWidth={1.7} /> Dokümantasyon
        </button>
        <a className="menu-ogesi" href="/docs" target="_blank" rel="noreferrer">
          <Braces size={18} strokeWidth={1.7} /> API test arayüzü <ArrowUpRight size={14} className="menu-dis-ok" />
        </a>
        <span className="menu-ogesi" aria-disabled="true" title="Sonraki aşamada">
          <Share2 size={18} strokeWidth={1.7} /> iNaturalist <span className="rozet-yakinda">yakında</span>
        </span>

        {anaModel && (
          <div className="model-kutusu">
            <span className="ikon"><BrainCircuit size={17} /></span>
            <div>
              <strong>{modelAdi(anaModel.mimari)} · m000</strong>
              mAP50-95 %{yuzde(anaModel.metrikler.map50_95)}
            </div>
            <span className="canli-nokta" title="Model hazır" />
          </div>
        )}
      </nav>

      <main className="icerik">
        {sayfa === 'genel' && <GenelBakis git={git} />}
        {sayfa === 'tespit' && <Tespit />}
        {sayfa === 'defter' && <Defter fotografEkle={() => git('tespit')} />}
        {sayfa === 'turler' && <Turler arama={arama} setArama={setArama} />}
        {sayfa === 'modeller' && <Modeller />}
        {sayfa === 'lab' && <Laboratuvar />}
      </main>
    </div>
  )
}
