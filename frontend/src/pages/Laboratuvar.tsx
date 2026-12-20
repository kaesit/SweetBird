import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { CheckCircle2, FlaskConical, ImageUp, Loader2, Play, XCircle } from 'lucide-react'
import { api } from '../api'
import type { Karsilastirma, KarsilastirmaSatiri } from '../api'
import { MimariLejanti, PAY_RENK, PayGrafigi } from '../components/Grafikler'
import { modelAdi, payEtiketi, sayi, useVeri, yuzde } from '../yardimcilar'

const ORNEK = '/ornek/kizilgerdan.jpg'

// İç içe kutuların etiketleri çakışmasın diye her pay farklı köşeye yazılır
const ETIKET_KONUMU: Record<number, CSSProperties> = {
  10: { left: -2, top: -24 },
  5: { right: -2, top: -24 },
  0: { left: -2, bottom: -25, top: 'auto' },
  [-5]: { right: -2, bottom: -25, top: 'auto' },
  [-10]: { left: '50%', top: -24, transform: 'translateX(-50%)' },
}
const ESIKLER = [0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95]

/** Merkezi aynı, alanı (1 + pay) katına çıkarılmış iki kutunun IoU'su */
function esMerkezliIou(pay: number) {
  const oran = 1 + pay
  return Math.min(oran, 1) / Math.max(oran, 1)
}

export function Laboratuvar() {
  const { veri: modeller } = useVeri(api.modeller)
  const [mimari, setMimari] = useState('yolov10n')
  const [foto, setFoto] = useState<{ url: string; dosya: File; ornek: boolean } | null>(null)
  const [sonuc, setSonuc] = useState<Karsilastirma | null>(null)
  const [hata, setHata] = useState<string | null>(null)
  const [calisiyor, setCalisiyor] = useState(false)
  const [gizli, setGizli] = useState<Set<number>>(new Set())
  const girdi = useRef<HTMLInputElement>(null)

  // Açılışta örnek fotoğrafı yükle
  useEffect(() => {
    fetch(ORNEK).then((r) => r.blob()).then((b) =>
      setFoto({ url: ORNEK, dosya: new File([b], 'kizilgerdan.jpg', { type: 'image/jpeg' }), ornek: true }))
  }, [])

  // Fotoğraf veya mimari değişince karşılaştırmayı çalıştır
  useEffect(() => {
    if (!foto) return
    let iptal = false
    setCalisiyor(true)
    setHata(null)
    api.karsilastir(foto.dosya, mimari, 0.25)
      .then((s) => !iptal && setSonuc(s))
      .catch((e: Error) => !iptal && setHata(e.message))
      .finally(() => !iptal && setCalisiyor(false))
    return () => { iptal = true }
  }, [foto, mimari])

  function fotoSec(f?: File) {
    if (!f || !f.type.startsWith('image/')) return
    if (foto && !foto.ornek) URL.revokeObjectURL(foto.url)
    setSonuc(null)
    setFoto({ url: URL.createObjectURL(f), dosya: f, ornek: false })
  }

  const metrik = (pay: number) => modeller?.pay_deneyi[mimari]?.find((n) => n.pay === pay)?.map50_95
  const satir = (pay: number) => sonuc?.sonuclar.find((s) => s.pay === pay)

  return (
    <>
      <header className="ust-bilgi">
        <div>
          <div className="ust-etiket"><FlaskConical size={13} /> Eğitim laboratuvarı</div>
          <h1 className="sayfa-baslik">Böyle eğitilmez.</h1>
          <p className="alt-baslik" style={{ maxWidth: 720 }}>
            Aynı veri, aynı mimari, aynı 150 epoch. Tek fark: pay modellerinde eğitim etiketlerindeki kutuların alanı
            %5 ve %10 büyütülüp küçültüldü. Sonuç aşağıda, aynı fotoğraf üzerinde canlı olarak.
          </p>
        </div>
      </header>

      {/* ---------------- Canlı karşılaştırma ---------------- */}
      <section className="kart">
        <div className="kart-baslik">
          <span>Canlı karşılaştırma · aynı fotoğraf, beş model</span>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <div className="segment kucuk">
              {['yolov8n', 'yolov10n'].map((m) => (
                <button key={m} className={mimari === m ? 'secili' : ''} onClick={() => setMimari(m)}>{modelAdi(m)}</button>
              ))}
            </div>
            <button className="dugme ikincil" style={{ padding: '6px 12px', fontSize: 13 }} onClick={() => girdi.current?.click()}>
              <ImageUp size={14} /> Kendi fotoğrafın
            </button>
            <input ref={girdi} type="file" accept="image/*" hidden onChange={(e) => fotoSec(e.target.files?.[0])} />
          </div>
        </div>

        <div className="lab-izgara">
          <div className="foto-sahne lab-sahne">
            {foto && <img src={foto.url} alt="Karşılaştırılan fotoğraf" />}
            {sonuc && [...sonuc.sonuclar].sort((a, b) => b.pay - a.pay).map((s) => s.en_iyi && !gizli.has(s.pay) && (
              <div key={s.pay} className={`lab-kutu ${s.pay === 0 ? 'ana' : ''}`} style={{
                left: `${(s.en_iyi.x1 / sonuc.genislik) * 100}%`,
                top: `${(s.en_iyi.y1 / sonuc.yukseklik) * 100}%`,
                width: `${((s.en_iyi.x2 - s.en_iyi.x1) / sonuc.genislik) * 100}%`,
                height: `${((s.en_iyi.y2 - s.en_iyi.y1) / sonuc.yukseklik) * 100}%`,
                borderColor: PAY_RENK[s.pay],
              }}>
                <span style={{ background: PAY_RENK[s.pay], ...ETIKET_KONUMU[s.pay] }}>{payEtiketi(s.pay)}</span>
              </div>
            ))}
            {calisiyor && (
              <div className="lab-yukleniyor"><Loader2 size={18} className="donen" /> Beş model çalışıyor… (ilk seferde modeller yüklenir)</div>
            )}
            {foto?.ornek && <div className="lab-kunye">Fotoğraf: F. C. Franklin · CC BY-SA 3.0</div>}
          </div>

          <div>
            {hata && <div className="hata-kutusu" style={{ marginBottom: 10 }}>{hata}</div>}
            <div style={{ overflowX: 'auto' }}>
            <table className="tablo">
              <thead>
                <tr><th /><th>Model</th><th>Kutu alanı</th><th>IoU</th><th>Güven</th><th>mAP50-95</th></tr>
              </thead>
              <tbody>
                {[-10, -5, 0, 5, 10].map((pay) => {
                  const s: KarsilastirmaSatiri | undefined = satir(pay)
                  const sapma = s?.alan_orani != null ? (s.alan_orani - 1) * 100 : null
                  return (
                    <tr key={pay} className={pay === 0 ? 'vurgulu' : ''} style={{ opacity: gizli.has(pay) ? 0.4 : 1 }}>
                      <td>
                        <input type="checkbox" aria-label={`${payEtiketi(pay)} kutusunu göster`} checked={!gizli.has(pay)}
                          onChange={() => setGizli((g) => { const y = new Set(g); if (y.has(pay)) y.delete(pay); else y.add(pay); return y })}
                          style={{ accentColor: PAY_RENK[pay] }} />
                      </td>
                      <td><b style={{ color: PAY_RENK[pay] }}>{payEtiketi(pay)}</b></td>
                      <td>
                        {sapma == null ? '—' : pay === 0 ? 'referans'
                          : <span className={`cip ${Math.abs(sapma) >= 5 ? 'kirmizi' : 'sari'}`}>{sapma > 0 ? '+' : ''}{sayi(sapma, 1)}%</span>}
                      </td>
                      <td>{s?.iou == null ? '—' : sayi(s.iou, 3)}</td>
                      <td>{s?.en_iyi ? `%${yuzde(s.en_iyi.guven)}` : '—'}</td>
                      <td>{metrik(pay) != null ? `%${yuzde(metrik(pay))}` : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            </div>
            <p className="kart-alt" style={{ marginTop: 10, lineHeight: 1.55 }}>
              Kutu alanı ve IoU, ana (m000) modelin kutusuna göredir; elle çizilmiş gerçek kutu değildir.
              mAP50-95 sütunu modellerin eğitim sonundaki doğrulama metriğidir.
            </p>
            {sonuc && <Bulgu sonuc={sonuc} />}
          </div>
        </div>
      </section>

      <div className="lab-alt-izgara">
        <IouOyunAlani canli={sonuc} />

        <section className="kart">
          <div className="kart-baslik"><span>Kanıt: metrikler ne söylüyor?</span></div>
          {modeller && <PayGrafigi deney={modeller.pay_deneyi} yukseklik={210} />}
          {modeller && (
            <div className="kart-ayak" style={{ alignItems: 'center' }}>
              <MimariLejanti mimariler={Object.keys(modeller.pay_deneyi)} /><span>mAP50-95</span>
            </div>
          )}
          <p className="metin-paragraf">
            Aynı modellerin mAP50 değerleri %95,5 ile %96,2 arasında; yani “kuşu buldu mu?” sorusuna hepsi aynı cevabı veriyor.
            Fark yalnızca kutunun ne kadar doğru çizildiğini ölçen mAP50-95’te ortaya çıkıyor.
          </p>
        </section>
      </div>

      <section className="kart" style={{ marginTop: 14 }}>
        <div className="kart-baslik"><span>Dersler</span></div>
        <ol className="ders-listesi">
          <li>
            <strong>Model etiketteki hatayı aynen öğrenir.</strong>
            <span>
              {satir(10)?.alan_orani != null && satir(-10)?.alan_orani != null
                ? <>Bu fotoğrafta +%10 ile eğitilen model kutuyu %{sayi((satir(10)!.alan_orani! - 1) * 100, 1)} büyük, −%10 ile eğitilen %{sayi((1 - satir(-10)!.alan_orani!) * 100, 1)} küçük çizdi. Etiketteki sistematik hata, tahminde sistematik hataya dönüşür.</>
                : 'Pay modelleri, eğitildikleri kutu payını tahminlerine taşır.'}
            </span>
          </li>
          <li>
            <strong>Güven skoru hatayı göstermez.</strong>
            <span>Yanlış boyutta kutu çizen modeller, ana modelle neredeyse aynı güvenle sonuç veriyor. Güven skoruna bakarak hatayı fark edemezsin; ancak ölçerek bulabilirsin.</span>
          </li>
          <li>
            <strong>mAP50 tek başına yanıltır.</strong>
            <span>Bütün modeller mAP50’de neredeyse eşit. Kutu kalitesini görmek için mAP50-95 (veya daha yüksek IoU eşikleri) raporlanmalı.</span>
          </li>
          <li>
            <strong>Doğru yol: sıkı ve tutarlı etiket.</strong>
            <span>Kutu nesnenin kenarlarına oturmalı ve tüm veri setinde aynı kurala göre çizilmeli. Daha geniş bağlam gerekiyorsa bu, etiketi bozarak değil veri artırma (kırpma, ölçekleme) ile sağlanmalı.</span>
          </li>
        </ol>
      </section>
    </>
  )
}

/** Canlı sonuçtan tek cümlelik bulgu */
function Bulgu({ sonuc }: { sonuc: Karsilastirma }) {
  const arti = sonuc.sonuclar.find((s) => s.pay === 10)
  const ana = sonuc.sonuclar.find((s) => s.pay === 0)
  if (!arti?.en_iyi || !ana?.en_iyi || arti.alan_orani == null) {
    return <div className="bilgi" style={{ marginTop: 12 }}>Fotoğrafta tüm modellerin bulduğu bir kuş yok; karşılaştırma için kuşun net göründüğü bir fotoğraf dene.</div>
  }
  return (
    <div className="uyari" style={{ marginTop: 12 }}>
      +%10 modeli kutuyu <b>%{sayi((arti.alan_orani - 1) * 100, 1)}</b> büyük çizdi (IoU {sayi(arti.iou ?? 0, 3)}),
      ama güveni %{yuzde(arti.en_iyi.guven)} — ana modelin %{yuzde(ana.en_iyi.guven)} güveniyle neredeyse aynı.
    </div>
  )
}

/* ---------------- IoU oyun alanı ---------------- */
function IouOyunAlani({ canli }: { canli: Karsilastirma | null }) {
  const [pay, setPay] = useState(10)
  const deger = esMerkezliIou(pay / 100)
  const gecen = ESIKLER.filter((e) => deger >= e - 1e-9).length
  // Kutuların çizimi: referans 120 birim kare, diğeri alanı (1 + pay) katı
  const kenar = 120 * Math.sqrt(1 + pay / 100)

  return (
    <section className="kart">
      <div className="kart-baslik"><span>Neden zarar veriyor? IoU oyun alanı</span></div>
      <p className="metin-paragraf" style={{ marginTop: 0 }}>
        mAP50-95, kutunun doğru sayılması için 10 farklı IoU eşiğinin (0,50 → 0,95) ortalamasını alır.
        Kutunun alanını değiştir: merkezi tam isabet olsa bile hangi eşiklerin kaybedildiğini gör.
      </p>

      <div className="iou-izgara">
        <svg viewBox="0 0 200 200" className="iou-cizim" aria-label="Referans ve ölçeklenmiş kutu">
          <rect x="1" y="1" width="198" height="198" rx="16" fill="#f7f8f5" stroke="#ececea" />
          <rect x={100 - kenar / 2} y={100 - kenar / 2} width={kenar} height={kenar} rx="4"
            fill={pay >= 0 ? 'rgba(138,100,224,.12)' : 'rgba(226,87,122,.12)'} stroke={pay >= 0 ? '#8a64d6' : '#e2577a'} strokeWidth="2" strokeDasharray="5 4" />
          <rect x="40" y="40" width="120" height="120" rx="4" fill="none" stroke="#141816" strokeWidth="2.5" />
          <text x="100" y="192" textAnchor="middle" fontSize="10" fill="#979c98">siyah: doğru kutu · kesikli: paylı kutu</text>
        </svg>

        <div>
          <div className="alan" style={{ marginBottom: 10 }}>
            <label htmlFor="pay">Kutu alanı payı <span>{pay > 0 ? '+' : ''}{pay}%</span></label>
            <input id="pay" type="range" min={-20} max={20} step={1} value={pay} onChange={(e) => setPay(Number(e.target.value))} />
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <span className="deger" style={{ fontSize: 40 }}>{sayi(deger, 3)}</span>
            <span className="birim">IoU</span>
          </div>
          <div className="esik-izgara">
            {ESIKLER.map((e) => {
              const ok = deger >= e - 1e-9
              return (
                <span key={e} className={`esik ${ok ? 'gecti' : 'kaldi'}`}>
                  {ok ? <CheckCircle2 size={12} /> : <XCircle size={12} />} {sayi(e, 2)}
                </span>
              )
            })}
          </div>
          <p className="kart-alt" style={{ marginTop: 8 }}>
            <b>{gecen}/10</b> eşik geçildi → bu tek kutu en iyi ihtimalle mAP50-95’e %{sayi(gecen * 10)} katkı verir.
          </p>
        </div>
      </div>

      {canli && (
        <div className="canli-iou">
          <Play size={13} /> Canlı sonuçta gerçek IoU’lar:
          {canli.sonuclar.filter((s) => s.pay !== 0 && s.iou != null).map((s) => (
            <button key={s.pay} className="cip gri" onClick={() => setPay(s.pay)} title="Bu payı oyun alanında göster">
              <i style={{ width: 8, height: 8, borderRadius: 2, background: PAY_RENK[s.pay], display: 'inline-block' }} />
              {payEtiketi(s.pay)} → {sayi(s.iou!, 3)}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
