import { useEffect, useState } from 'react'
import { BrainCircuit } from 'lucide-react'
import { api } from '../api'
import type { Egri, ModelOzet } from '../api'
import { EgriGrafigi, MimariLejanti, MIMARI_RENK, PAY_RENK, PayGrafigi } from '../components/Grafikler'
import type { EgriSerisi } from '../components/Grafikler'
import { modelAdi, payEtiketi, sayi, useVeri, yuzde } from '../yardimcilar'

type Metrik = 'map50_95' | 'map50'
const METRIK_ADI: Record<Metrik, string> = { map50_95: 'mAP50-95', map50: 'mAP50' }

export function Modeller() {
  const { veri, hata } = useVeri(api.modeller)
  const [payMetrik, setPayMetrik] = useState<Metrik>('map50_95')
  const [egriMimari, setEgriMimari] = useState('yolov8n')
  const [egriMetrik, setEgriMetrik] = useState<Metrik>('map50_95')
  const [egriler, setEgriler] = useState<Record<string, Egri>>({})

  const egriModelleri = (veri?.modeller ?? [])
    .filter((m) => m.mimari === egriMimari)
    .sort((a, b) => a.pay - b.pay)

  useEffect(() => {
    egriModelleri.filter((m) => !egriler[m.id]).forEach((m) => {
      api.egri(m.id).then((e) => setEgriler((onceki) => ({ ...onceki, [m.id]: e })))
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [veri, egriMimari])

  if (hata) return <div className="hata-kutusu">Model bilgileri alınamadı: {hata}</div>
  if (!veri) return null

  const anaModeller = veri.modeller.filter((m) => m.ana_model)
  const anaSozluk = Object.fromEntries(anaModeller.map((m) => [m.mimari, m]))
  const tablo = [...veri.modeller].sort((a, b) => a.mimari.localeCompare(b.mimari) || a.pay - b.pay)
  const seriler: EgriSerisi[] = egriModelleri
    .filter((m) => egriler[m.id])
    .map((m) => ({ ad: m.id, renk: PAY_RENK[m.pay] ?? '#999', degerler: egriler[m.id][egriMetrik], kesikli: m.pay !== 0 }))

  return (
    <>
      <header className="ust-bilgi">
        <div>
          <div className="ust-etiket"><BrainCircuit size={13} /> Modeller</div>
          <h1 className="sayfa-baslik">Modeller</h1>
          <p className="alt-baslik">COCO üzerinde önceden eğitilmiş YOLO modelleri, 25 bölgesel kuş türü için ek eğitimle uzmanlaştırıldı.</p>
        </div>
      </header>

      <div className="modeller-ust">
        {anaModeller.map((m, i) => <AnaModelKarti key={m.id} m={m} renk={i === 0 ? 'mor' : 'mavi'} />)}
      </div>

      <div className="modeller-izgara">
        <section className="kart">
          <div className="kart-baslik">
            <span>Pay deneyi</span>
            <MetrikSecici deger={payMetrik} degistir={setPayMetrik} />
          </div>
          <PayGrafigi deney={veri.pay_deneyi} metrik={payMetrik} yukseklik={240} />
          <div className="kart-ayak" style={{ alignItems: 'center' }}>
            <MimariLejanti mimariler={Object.keys(veri.pay_deneyi)} />
            <span>{METRIK_ADI[payMetrik]}</span>
          </div>
          <p className="metin-paragraf">
            Pay modellerinde eğitim kutularının <b>alanı</b> %5 ve %10 büyütülüp küçültüldü. Kuşu bulma oranı (mAP50)
            neredeyse hiç değişmiyor; ama kutunun kuşa ne kadar sıkı oturduğunu ölçen mAP50-95, pay büyüdükçe belirgin
            biçimde düşüyor. Bu yüzden uygulamada kutulara dokunulmadan eğitilen <b>m000</b> modelleri kullanılıyor.
          </p>
          <p className="kart-alt" style={{ marginTop: 8 }}>
            Not: Her model kendi (aynı payla değiştirilmiş) doğrulama setinde ölçüldü. Tamamen adil bir karşılaştırma için
            hepsinin m000 doğrulama setinde yeniden değerlendirilmesi gerekir.
          </p>
        </section>

        <section className="kart">
          <div className="kart-baslik">
            <span>Eğitim eğrileri</span>
            <MetrikSecici deger={egriMetrik} degistir={setEgriMetrik} />
          </div>
          <div className="segment" style={{ marginBottom: 10 }}>
            {Object.keys(veri.pay_deneyi).map((m) => (
              <button key={m} className={egriMimari === m ? 'secili' : ''} onClick={() => setEgriMimari(m)}>{modelAdi(m)}</button>
            ))}
          </div>
          <EgriGrafigi seriler={seriler} yukseklik={230} />
          <div className="lejant" style={{ marginTop: 8 }}>
            {egriModelleri.map((m) => (
              <span key={m.id}><i style={{ background: PAY_RENK[m.pay] }} />{payEtiketi(m.pay)}</span>
            ))}
            <span style={{ marginLeft: 'auto', color: '#9a9f9b' }}>yatay eksen: epoch</span>
          </div>
        </section>
      </div>

      <section className="kart" style={{ marginTop: 14 }}>
        <div className="kart-baslik"><span>Tüm modeller</span><span className="kart-alt">150 epoch · 640 px · tohum 0</span></div>
        <div style={{ overflowX: 'auto' }}>
          <table className="tablo">
            <thead>
              <tr>
                <th>Model</th><th>Pay</th><th>Precision</th><th>Recall</th><th>mAP50</th><th>mAP50-95</th><th>m000'a göre</th>
              </tr>
            </thead>
            <tbody>
              {tablo.map((m) => {
                const fark = (m.metrikler.map50_95 - (anaSozluk[m.mimari]?.metrikler.map50_95 ?? 0)) * 100
                return (
                  <tr key={m.id} className={m.ana_model ? 'vurgulu' : ''}>
                    <td><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, marginRight: 8, background: MIMARI_RENK[m.mimari] }} />{modelAdi(m.mimari)}</td>
                    <td>{m.ana_model ? <span className="cip yesil">m000 · ana</span> : payEtiketi(m.pay)}</td>
                    <td>{yuzde(m.metrikler.precision)}</td>
                    <td>{yuzde(m.metrikler.recall)}</td>
                    <td>{yuzde(m.metrikler.map50)}</td>
                    <td><strong>{yuzde(m.metrikler.map50_95)}</strong></td>
                    <td>{m.ana_model ? '—' : <span className={`cip ${fark < 0 ? 'kirmizi' : 'yesil'}`}>{fark > 0 ? '+' : ''}{sayi(fark, 1)} puan</span>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}

function AnaModelKarti({ m, renk }: { m: ModelOzet; renk: string }) {
  return (
    <section className={`kart canli ${renk}`}>
      <div className="kart-baslik"><span>{modelAdi(m.mimari)} · m000</span><span className="cip" style={{ color: '#1d211f' }}>Ana model</span></div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 6 }}>
        <span className="deger" style={{ fontSize: 52 }}>{yuzde(m.metrikler.map50_95)}</span>
        <span className="birim">% mAP50-95</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginTop: 'auto', paddingTop: 16 }}>
        {[['mAP50', m.metrikler.map50], ['Precision', m.metrikler.precision], ['Recall', m.metrikler.recall]].map(([ad, d]) => (
          <div key={ad as string} className="cam-hucre">
            <div className="kart-alt">{ad}</div>
            <div style={{ fontSize: 18, fontWeight: 600 }}>%{yuzde(d as number)}</div>
          </div>
        ))}
      </div>
      <div className="kart-alt" style={{ marginTop: 10 }}>
        Eğitim: {new Date(m.egitim_tarihi).toLocaleDateString('tr-TR')} · {m.epoch} epoch · {m.goruntu_boyutu} px
      </div>
    </section>
  )
}

function MetrikSecici({ deger, degistir }: { deger: Metrik; degistir: (m: Metrik) => void }) {
  return (
    <div className="segment kucuk">
      {(Object.keys(METRIK_ADI) as Metrik[]).map((m) => (
        <button key={m} className={deger === m ? 'secili' : ''} onClick={() => degistir(m)}>
          {METRIK_ADI[m]}
        </button>
      ))}
    </div>
  )
}
