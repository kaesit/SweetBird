import { useEffect, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import { Camera, CalendarClock, Globe2, Loader2, MapPin, ScanSearch, ShieldCheck, Upload } from 'lucide-react'
import { api } from '../api'
import type { Gozlem } from '../api'
import { DUSUK_GUVEN, modelAdi, sayi, useVeri, yuzde } from '../yardimcilar'
import { TurDagilimi } from '../components/TurHaritasi'

const MODELLER = ['yolov8n', 'yolov10n']

export function Tespit() {
  const [dosya, setDosya] = useState<File | null>(null)
  const [onizleme, setOnizleme] = useState<string | null>(null)
  const [model, setModel] = useState('yolov8n')
  const [guven, setGuven] = useState(0.25)
  const [sonuc, setSonuc] = useState<Gozlem | null>(null)
  const [hata, setHata] = useState<string | null>(null)
  const [calisiyor, setCalisiyor] = useState(false)
  const [uzerinde, setUzerinde] = useState(false)
  const girdi = useRef<HTMLInputElement>(null)
  const kamera = useRef<HTMLInputElement>(null)

  useEffect(() => () => { if (onizleme) URL.revokeObjectURL(onizleme) }, [onizleme])

  function sec(f: File | undefined) {
    if (!f) return
    if (!f.type.startsWith('image/')) {
      setHata('Lütfen bir görüntü dosyası seçin.')
      return
    }
    setDosya(f)
    setOnizleme(URL.createObjectURL(f))
    setSonuc(null)
    setHata(null)
  }

  function birak(e: DragEvent) {
    e.preventDefault()
    setUzerinde(false)
    sec(e.dataTransfer.files[0])
  }

  async function analizEt() {
    if (!dosya) return
    setCalisiyor(true)
    setHata(null)
    try {
      setSonuc(await api.tespit(dosya, model, guven))
    } catch (e) {
      setHata((e as Error).message)
    } finally {
      setCalisiyor(false)
    }
  }

  return (
    <>
      <header className="ust-bilgi">
        <div>
          <div className="ust-etiket"><ScanSearch size={13} /> Tespit</div>
          <h1 className="sayfa-baslik">Tür tespiti</h1>
          <p className="alt-baslik">Bir kuş fotoğrafı yükle; model türü ve konumunu fotoğraf üzerinde işaretlesin.</p>
        </div>
      </header>

      <div className="tespit-izgara">
        <section>
          {!onizleme ? (
            <div className={`birakma-alani ${uzerinde ? 'uzerinde' : ''}`} role="button" tabIndex={0}
              onClick={() => girdi.current?.click()}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && girdi.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setUzerinde(true) }}
              onDragLeave={() => setUzerinde(false)} onDrop={birak}>
              <div>
                <div className="yukleme-ikonu"><Upload size={26} strokeWidth={1.7} /></div>
                <strong style={{ fontSize: 17, letterSpacing: '-0.01em' }}>Fotoğrafı buraya bırak</strong>
                <div className="kart-alt" style={{ marginTop: 6 }}>ya da seçmek için tıkla · JPG, PNG · en fazla 10 MB</div>
                <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginTop: 16 }}>
                  <span className="cip gri">25 bölgesel tür</span>
                  <span className="cip gri">EXIF konumu silinir</span>
                </div>
                <button type="button" className="dugme kamera-dugmesi" style={{ marginTop: 16 }}
                  onClick={(e) => { e.stopPropagation(); kamera.current?.click() }}>
                  <Camera size={16} /> Kamerayla çek
                </button>
              </div>
            </div>
          ) : (
            <div className="foto-sahne" onDragOver={(e) => e.preventDefault()} onDrop={birak}>
              <img src={sonuc ? sonuc.foto_url : onizleme} alt="Analiz edilen fotoğraf" />
              {sonuc?.tespitler.map((t, i) => (
                <div key={i} className={`tespit-kutusu ${t.guven < DUSUK_GUVEN ? 'dusuk' : ''}`} style={{
                  left: `${(t.x1 / sonuc.genislik) * 100}%`,
                  top: `${(t.y1 / sonuc.yukseklik) * 100}%`,
                  width: `${((t.x2 - t.x1) / sonuc.genislik) * 100}%`,
                  height: `${((t.y2 - t.y1) / sonuc.yukseklik) * 100}%`,
                }}>
                  <span>{t.tur.turkce_ad} · %{yuzde(t.guven, 0)}</span>
                </div>
              ))}
            </div>
          )}
          <input ref={girdi} type="file" accept="image/*" hidden onChange={(e) => sec(e.target.files?.[0])} />
          {/* Telefonda doğrudan arka kamerayı açar; masaüstünde düğme gizlidir */}
          <input ref={kamera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => sec(e.target.files?.[0])} />
          {onizleme && (
            <button className="dugme ikincil" style={{ marginTop: 12 }} onClick={() => girdi.current?.click()}>
              Başka fotoğraf seç
            </button>
          )}
        </section>

        <aside style={{ display: 'grid', gap: 14 }}>
          <section className="kart">
            <div className="alan">
              <label>Model</label>
              <div className="segment">
                {MODELLER.map((m) => (
                  <button key={m} className={model === m ? 'secili' : ''} onClick={() => setModel(m)}>{modelAdi(m)}</button>
                ))}
              </div>
            </div>
            <div className="alan">
              <label htmlFor="guven">Güven eşiği <span>%{yuzde(guven, 0)}</span></label>
              <input id="guven" type="range" min={0.05} max={0.95} step={0.05} value={guven}
                onChange={(e) => setGuven(Number(e.target.value))} />
            </div>
            <button className="dugme tam" disabled={!dosya || calisiyor} onClick={analizEt}>
              {calisiyor ? <Loader2 size={16} className="donen" /> : <ScanSearch size={16} />}
              {calisiyor ? 'Analiz ediliyor…' : 'Analiz et'}
            </button>
            <p className="kart-alt" style={{ margin: '10px 0 0' }}>
              İlk analiz, modelin belleğe yüklenmesi nedeniyle birkaç saniye sürebilir.
            </p>
          </section>

          {hata && <div className="hata-kutusu">{hata}</div>}

          {sonuc && (
            <section className="kart">
              <div className="kart-baslik">
                <span>Sonuç</span>
                <span className="kart-alt">{modelAdi(sonuc.model)} · {sayi(sonuc.sure_ms)} ms</span>
              </div>
              {sonuc.tespitler.length === 0 ? (
                <p className="metin-paragraf">%{yuzde(sonuc.guven_esigi, 0)} güven eşiğinin üzerinde kuş bulunamadı. Eşiği düşürmeyi veya kuşun daha yakından çekildiği bir fotoğrafı deneyebilirsin.</p>
              ) : (
                <ul className="liste">
                  {sonuc.tespitler.map((t, i) => (
                    <li key={i} className="liste-ogesi" style={{ display: 'block' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <div className="liste-metin">
                          <strong>{t.tur.turkce_ad}</strong>
                          <span><i>{t.tur.bilimsel_ad}</i> · {t.tur.ingilizce_ad}</span>
                        </div>
                        <strong style={{ fontVariantNumeric: 'tabular-nums' }}>%{yuzde(t.guven)}</strong>
                      </div>
                      <div className={`guven-cubugu ${t.guven < DUSUK_GUVEN ? 'dusuk' : ''}`}>
                        <div style={{ width: `${t.guven * 100}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {sonuc.tespitler.some((t) => t.guven < DUSUK_GUVEN) && (
                <div className="uyari" style={{ marginTop: 10 }}>
                  Kesikli çerçeveli sonuçların güveni %{yuzde(DUSUK_GUVEN, 0)}'nin altında; bir gözlemci tarafından doğrulanması önerilir.
                </div>
              )}
              {sonuc.yeniden_analiz && (
                <div className="bilgi" style={{ marginTop: 10 }}>
                  Bu fotoğraf daha önce analiz edilmişti; yeni gözlem açılmadı, mevcut kayıt bu sonuçla güncellendi.
                </div>
              )}
              <div style={{ marginTop: 12, borderTop: '1px solid var(--cizgi)', paddingTop: 8 }}>
                <div className="meta-satiri"><CalendarClock size={14} />
                  {sonuc.cekim_tarihi ? new Date(sonuc.cekim_tarihi).toLocaleString('tr-TR') : 'Çekim tarihi fotoğrafta yok'}
                </div>
                <div className="meta-satiri"><MapPin size={14} />
                  {sonuc.enlem != null && sonuc.boylam != null
                    ? `${sayi(sonuc.enlem, 4)}, ${sayi(sonuc.boylam, 4)}`
                    : 'Konum bilgisi yok'}
                </div>
                <div className="meta-satiri"><ShieldCheck size={14} /> Saklanan kopyadan EXIF bilgileri silindi.</div>
              </div>
            </section>
          )}
        </aside>
      </div>

      {sonuc && sonuc.tespitler.length > 0 && (
        <TespitDagilimi key={`${sonuc.id}-${sonuc.model}-${sonuc.guven_esigi}`} gozlem={sonuc} onGuncellendi={setSonuc} />
      )}
    </>
  )
}

/** Tespit sonucunun altında: bulunan türün iNaturalist dağılımı ve fotoğraf konumunun değerlendirmesi */
function TespitDagilimi({ gozlem, onGuncellendi }: { gozlem: Gozlem; onGuncellendi: (g: Gozlem) => void }) {
  const { veri: turler } = useVeri(api.turler)
  const bulunanlar = [...new Map(gozlem.tespitler.map((t) => [t.sinif_id, t.tur])).values()]
  const [seciliId, setSeciliId] = useState(bulunanlar[0]?.sinif_id)
  const tur = turler?.find((t) => t.sinif_id === seciliId)

  return (
    <section className="kart belir" style={{ marginTop: 18 }}>
      <div className="kart-baslik">
        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Globe2 size={16} /> Bu tür nerede görülüyor?</span>
        {bulunanlar.length > 1 && (
          <div className="segment kucuk">
            {bulunanlar.map((t) => (
              <button key={t.sinif_id} className={t.sinif_id === seciliId ? 'secili' : ''} onClick={() => setSeciliId(t.sinif_id)}>{t.turkce_ad}</button>
            ))}
          </div>
        )}
      </div>
      {tur ? <TurDagilimi key={tur.sinif_id} tur={tur} gozlem={gozlem} onGozlemGuncellendi={onGuncellendi} yukseklik={480} />
           : <div className="meta-satiri"><Loader2 size={14} className="donen" /> Yükleniyor…</div>}
    </section>
  )
}
