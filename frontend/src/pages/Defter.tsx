import { useCallback, useEffect, useState } from 'react'
import { CalendarClock, Download, Loader2, MapPin, NotebookPen, Trash2 } from 'lucide-react'
import { api } from '../api'
import type { Gozlem } from '../api'
import { DUSUK_GUVEN, modelAdi, sayi, useVeri, yuzde } from '../yardimcilar'

const SAYFA_BOYU = 24

function tarihMetni(g: Gozlem): string {
  const iso = g.cekim_tarihi ?? g.olusturma
  const tarih = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso)
  if (Number.isNaN(tarih.getTime())) return iso
  return tarih.toLocaleString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export function Defter({ fotografEkle }: { fotografEkle: () => void }) {
  const { veri: turler } = useVeri(api.turler)
  const [tur, setTur] = useState<number | null>(null)
  const [gozlemler, setGozlemler] = useState<Gozlem[]>([])
  const [toplam, setToplam] = useState(0)
  const [yukleniyor, setYukleniyor] = useState(true)
  const [hata, setHata] = useState<string | null>(null)
  const [silinecek, setSilinecek] = useState<number | null>(null)
  const [siliniyor, setSiliniyor] = useState(false)

  const getir = useCallback(async (atla: number) => {
    setYukleniyor(true)
    try {
      const yanit = await api.defter(SAYFA_BOYU, atla, tur)
      setGozlemler((onceki) => (atla === 0 ? yanit.gozlemler : [...onceki, ...yanit.gozlemler]))
      setToplam(yanit.toplam)
      setHata(null)
    } catch (e) {
      setHata((e as Error).message)
    } finally {
      setYukleniyor(false)
    }
  }, [tur])

  useEffect(() => { void getir(0) }, [getir])

  async function sil(id: number) {
    setSiliniyor(true)
    try {
      await api.gozlemSil(id)
      setGozlemler((onceki) => onceki.filter((g) => g.id !== id))
      setToplam((t) => t - 1)
      setSilinecek(null)
    } catch (e) {
      setHata((e as Error).message)
    } finally {
      setSiliniyor(false)
    }
  }

  return (
    <>
      <header className="ust-bilgi">
        <div>
          <div className="ust-etiket"><NotebookPen size={13} /> Gözlemler</div>
          <h1 className="sayfa-baslik">Gözlem defteri</h1>
          <p className="alt-baslik">Analiz ettiğin her fotoğraf burada: tür, güven, çekim tarihi ve konum.</p>
        </div>
        <div className="defter-arac">
          <label className="secim">
            <span>Tür</span>
            <select value={tur ?? ''} onChange={(e) => setTur(e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">Tüm türler</option>
              {turler?.map((t) => <option key={t.sinif_id} value={t.sinif_id}>{t.turkce_ad}</option>)}
            </select>
          </label>
          <a className="dugme ikincil" href="/api/gozlemler.csv" download>
            <Download size={15} /> CSV indir
          </a>
        </div>
      </header>

      {hata && <div className="hata-kutusu" style={{ marginBottom: 14 }}>{hata}</div>}

      <div className="defter-ozet kart-alt">
        {tur === null ? 'Toplam' : `${turler?.find((t) => t.sinif_id === tur)?.turkce_ad ?? 'Bu tür'} içeren`} {sayi(toplam)} gözlem
        <span> · CSV, iNaturalist'in toplu içe aktarma sütunlarını kullanır.</span>
      </div>

      {!yukleniyor && gozlemler.length === 0 && !hata && (
        <section className="kart bos-durum" style={{ padding: '48px 16px' }}>
          <NotebookPen size={26} />
          <div>{tur === null ? 'Henüz gözlem yok.' : 'Bu türün gözlemi yok.'}</div>
          <button className="dugme" onClick={fotografEkle}>Fotoğraf analiz et</button>
        </section>
      )}

      <div className="defter-izgara">
        {gozlemler.map((g) => {
          const enIyi = g.tespitler[0]
          const digerleri = g.tespitler.length - 1
          return (
            <article key={g.id} className="kart defter-karti">
              <div className="defter-foto">
                <img src={g.foto_url} alt={enIyi ? enIyi.tur.turkce_ad : 'Gözlem fotoğrafı'} loading="lazy" />
                <span className="defter-no">#{g.id}</span>
              </div>
              <div className="defter-govde">
                <div className="defter-tur">
                  <div>
                    <strong>{enIyi ? enIyi.tur.turkce_ad : 'Kuş bulunamadı'}</strong>
                    {enIyi && <em>{enIyi.tur.bilimsel_ad}</em>}
                  </div>
                  {enIyi && (
                    <span className={`cip ${enIyi.guven < DUSUK_GUVEN ? 'sari' : 'yesil'}`}>%{yuzde(enIyi.guven, 0)}</span>
                  )}
                </div>
                {digerleri > 0 && <div className="kart-alt">+{digerleri} tespit daha</div>}
                <ul className="defter-bilgi">
                  <li><CalendarClock size={13} /> {tarihMetni(g)}{g.cekim_tarihi ? '' : ' (yükleme)'}</li>
                  <li>
                    <MapPin size={13} />
                    {g.enlem != null && g.boylam != null ? `${sayi(g.enlem, 4)}, ${sayi(g.boylam, 4)}` : 'Konum yok'}
                  </li>
                </ul>
                <div className="defter-alt">
                  {silinecek !== g.id && <span className="cip gri">{modelAdi(g.model)}</span>}
                  {silinecek === g.id ? (
                    <div className="sil-onay" role="alert">
                      <span>Kalıcı olarak silinsin mi?</span>
                      <button className="dugme ikincil kucuk" onClick={() => setSilinecek(null)} disabled={siliniyor}>Vazgeç</button>
                      <button className="dugme tehlike kucuk" onClick={() => sil(g.id)} disabled={siliniyor}>
                        {siliniyor ? <Loader2 size={13} className="donen" /> : 'Sil'}
                      </button>
                    </div>
                  ) : (
                    <button className="ikon-dugme" aria-label={`#${g.id} gözlemini sil`} title="Gözlemi sil" onClick={() => setSilinecek(g.id)}>
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </div>
            </article>
          )
        })}
      </div>

      {yukleniyor && <div className="bos-durum"><Loader2 className="donen" size={20} /></div>}
      {!yukleniyor && gozlemler.length < toplam && (
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 18 }}>
          <button className="dugme ikincil" onClick={() => getir(gozlemler.length)}>
            Daha fazla göster ({sayi(toplam - gozlemler.length)})
          </button>
        </div>
      )}
    </>
  )
}
