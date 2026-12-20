import { useRef, useState } from 'react'
import { Bird, Globe2, Search } from 'lucide-react'
import { api } from '../api'
import { TurDagilimi } from '../components/TurHaritasi'
import { sayi, useVeri } from '../yardimcilar'

export function Turler({ arama, setArama }: { arama: string; setArama: (s: string) => void }) {
  const { veri, hata } = useVeri(api.turler)
  const [seciliId, setSeciliId] = useState(0)
  const panel = useRef<HTMLElement>(null)

  const a = arama.trim().toLocaleLowerCase('tr-TR')
  const liste = (veri ?? []).filter((t) =>
    !a || [t.turkce_ad, t.bilimsel_ad, t.ingilizce_ad].some((ad) => ad.toLocaleLowerCase('tr-TR').includes(a)))
  const secili = veri?.find((t) => t.sinif_id === seciliId)

  function sec(id: number) {
    setSeciliId(id)
    panel.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <>
      <header className="ust-bilgi">
        <div>
          <div className="ust-etiket"><Bird size={13} /> Katalog</div>
          <h1 className="sayfa-baslik">Türler</h1>
          <p className="alt-baslik">
            Modelin tanıdığı {veri?.length ?? 25} bölgesel kuş türü. Bir türe tıkla; nerede görüldüğünü ve şehirlerdeki payını gör.
          </p>
        </div>
        <label className="arama" style={{ margin: 0, width: 300 }}>
          <Search size={15} />
          <input value={arama} onChange={(e) => setArama(e.target.value)} placeholder="Türkçe, Latince ya da İngilizce ad" />
        </label>
      </header>

      {hata && <div className="hata-kutusu">Türler alınamadı: {hata}</div>}

      {secili && (
        <section className="kart" ref={panel} style={{ marginBottom: 18, scrollMarginTop: 16 }}>
          <div className="kart-baslik">
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Globe2 size={16} /> Nerede görülüyor?</span>
            <span className="kart-alt">#{String(secili.sinif_id).padStart(2, '0')} · {secili.tespit_sayisi ?? 0} tespit bu platformda</span>
          </div>
          <TurDagilimi key={secili.sinif_id} tur={secili} />
        </section>
      )}

      <div className="tur-izgara">
        {liste.map((t) => (
          <button key={t.sinif_id} className={`kart tur-karti ${t.sinif_id === seciliId ? 'secili' : ''}`} onClick={() => sec(t.sinif_id)}>
            <div className="tur-foto">
              {t.inat && <img src={t.inat.foto.url} alt="" loading="lazy" title={t.inat.foto.atif} />}
              <span className="no">#{String(t.sinif_id).padStart(2, '0')}</span>
            </div>
            <div className="tur-govde">
              <span className="tur-ad">{t.turkce_ad}</span>
              <span className="latin">{t.bilimsel_ad}</span>
              <div className="kart-ayak">
                <span className="soluk">{t.inat ? `${sayi(t.inat.dunya)} gözlem` : t.ingilizce_ad}</span>
                <span className={`cip ${t.tespit_sayisi ? 'yesil' : 'gri'}`} title="Bu platformdaki tespit sayısı">{sayi(t.tespit_sayisi ?? 0)}</span>
              </div>
            </div>
          </button>
        ))}
        {veri && liste.length === 0 && <div className="bos-durum">“{arama}” ile eşleşen tür yok.</div>}
      </div>
    </>
  )
}
