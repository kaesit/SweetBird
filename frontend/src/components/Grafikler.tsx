import { ParentSize } from '@visx/responsive'
import { scaleLinear, scalePoint } from '@visx/scale'
import { LinePath, AreaClosed } from '@visx/shape'
import { curveMonotoneX } from '@visx/curve'
import { Group } from '@visx/group'
import type { PayDeneyi } from '../api'
import { modelAdi, payEtiketi, yuzde } from '../yardimcilar'

export const MIMARI_RENK: Record<string, string> = {
  yolov8n: '#1f2421',
  yolov10n: '#e8894a',
}

/** Pay deneyinde her payın rengi (Modeller ve Eğitim Laboratuvarı ortak) */
export const PAY_RENK: Record<number, string> = { [-10]: '#e2577a', [-5]: '#f0a43c', 0: '#141816', 5: '#4c7bd9', 10: '#8a64d6' }

/* ---------- Dalga çizgisi (kart içi küçük grafik) ---------- */
export function DalgaCizgi({ degerler, renk, yukseklik = 56, dolgu = false }: {
  degerler: number[]; renk: string; yukseklik?: number; dolgu?: boolean
}) {
  return (
    <ParentSize debounceTime={50}>
      {({ width }) => {
        if (width < 10 || degerler.length < 2) return <div style={{ height: yukseklik }} />
        const enAz = Math.min(...degerler)
        const enCok = Math.max(...degerler)
        const x = scaleLinear({ domain: [0, degerler.length - 1], range: [2, width - 2] })
        const y = scaleLinear({ domain: [enAz, enCok === enAz ? enAz + 1 : enCok], range: [yukseklik - 4, 4] })
        return (
          <svg width={width} height={yukseklik} aria-hidden>
            {dolgu && (
              <AreaClosed data={degerler} x={(_, i) => x(i)} y={(d) => y(d)} yScale={y}
                curve={curveMonotoneX} fill={renk} fillOpacity={0.12} />
            )}
            <LinePath data={degerler} x={(_, i) => x(i)} y={(d) => y(d)} curve={curveMonotoneX}
              stroke={renk} strokeWidth={2} strokeLinecap="round" />
          </svg>
        )
      }}
    </ParentSize>
  )
}

/* ---------- Dikey çubuklar ---------- */
export function Cubuklar({ degerler, renk = '#d5d8d3', vurgu = '#141816', yukseklik = 64, vurguAdet = 3 }: {
  degerler: number[]; renk?: string; vurgu?: string; yukseklik?: number; vurguAdet?: number
}) {
  const enCok = Math.max(...degerler, 1e-9)
  const enAz = Math.min(...degerler, 0)
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: yukseklik }} aria-hidden>
      {degerler.map((d, i) => {
        const vurgulu = i >= degerler.length - vurguAdet
        return (
          <div key={i} style={{
            flex: 1, borderRadius: 4, minWidth: 2,
            height: `${10 + ((d - enAz) / (enCok - enAz || 1)) * 90}%`,
            background: vurgulu ? vurgu : `linear-gradient(180deg, ${renk}, ${renk}55)`,
          }} />
        )
      })}
    </div>
  )
}

/* ---------- Yarım daire gösterge ---------- */
export function YarimGosterge({ oran, renk = '#e2577a' }: { oran: number | null; renk?: string }) {
  const r = 52
  const cx = 64
  const cy = 62
  const aci = Math.PI * (1 - Math.min(Math.max(oran ?? 0, 0), 1))
  const nx = cx + r * Math.cos(aci)
  const ny = cy - r * Math.sin(aci)
  return (
    <svg viewBox="0 0 128 70" width="100%" height="70" aria-hidden>
      <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`} fill="none" stroke="#f3c4cf" strokeWidth={2} strokeDasharray="2 4" />
      {oran != null && (
        <>
          <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${nx} ${ny}`} fill="none" stroke={renk} strokeWidth={2.5} strokeLinecap="round" />
          <circle cx={nx} cy={ny} r={5} fill="#fff" stroke={renk} strokeWidth={2.5} />
        </>
      )}
    </svg>
  )
}

/* ---------- Kutu boyutları: beş modelin kutusu iç içe (alan payına göre ölçekli) ---------- */
export function KutuBoyutlari() {
  // m000'ın elipsi temel alınır; diğerlerinin kenarları alan oranının karekökü kadar ölçeklenir
  const temelRx = 58
  const paylar = [10, 5, 0, -5, -10]
  return (
    <svg viewBox="0 0 200 92" width="100%" height="92" aria-hidden style={{ display: 'block' }}>
      {paylar.map((p) => {
        const s = Math.sqrt(1 + p / 100) ** 6        // görünür olsun diye farkı büyütülmüş ölçek
        const ana = p === 0
        return (
          <ellipse key={p} cx="100" cy="46" rx={temelRx * s} ry={temelRx * s * 0.62} fill={ana ? 'rgba(47,154,91,.08)' : 'none'}
            stroke={ana ? '#2f9a5b' : '#7cc08f'} strokeOpacity={ana ? 1 : 0.55}
            strokeWidth={ana ? 2 : 1} strokeDasharray={ana ? undefined : '3 3'} />
        )
      })}
      <text x="100" y="50" textAnchor="middle" fontSize="10" fontWeight="650" fill="#23784a">m000</text>
    </svg>
  )
}

/* ---------- Çoklu dalga: aynı eğitimden birkaç eğri ---------- */
export function CokluDalga({ seriler, yukseklik = 70 }: {
  seriler: { degerler: number[]; renk: string; opaklik?: number }[]; yukseklik?: number
}) {
  return (
    <ParentSize debounceTime={50}>
      {({ width }) => {
        if (width < 10) return <div style={{ height: yukseklik }} />
        const tum = seriler.flatMap((s) => s.degerler)
        const y = scaleLinear({ domain: [Math.min(...tum), Math.max(...tum)], range: [yukseklik - 6, 6] })
        const son = seriler[0]
        const x = scaleLinear({ domain: [0, son.degerler.length - 1], range: [2, width - 8] })
        return (
          <svg width={width} height={yukseklik} aria-hidden>
            {seriler.map((s, i) => (
              <LinePath key={i} data={s.degerler} x={(_, j) => x(j)} y={(d) => y(d)} curve={curveMonotoneX}
                stroke={s.renk} strokeOpacity={s.opaklik ?? 1} strokeWidth={i === 0 ? 2 : 1.2} />
            ))}
            <circle cx={x(son.degerler.length - 1)} cy={y(son.degerler[son.degerler.length - 1])} r={4.5}
              fill="#fff" stroke={son.renk} strokeWidth={2} />
          </svg>
        )
      }}
    </ParentSize>
  )
}

/* ---------- Pay deneyi: pay → metrik ---------- */
export function PayGrafigi({ deney, metrik = 'map50_95', yukseklik = 210 }: {
  deney: PayDeneyi; metrik?: 'map50' | 'map50_95'; yukseklik?: number
}) {
  const mimariler = Object.keys(deney)
  const tumDegerler = mimariler.flatMap((m) => deney[m].map((n) => n[metrik]))
  const paylar = [...new Set(mimariler.flatMap((m) => deney[m].map((n) => n.pay)))].sort((a, b) => a - b)
  const enAz = Math.min(...tumDegerler)
  const enCok = Math.max(...tumDegerler)
  const bosluk = Math.max((enCok - enAz) * 0.25, 0.005)

  return (
    <ParentSize debounceTime={50}>
      {({ width }) => {
        if (width < 50) return <div style={{ height: yukseklik }} />
        const sol = 40
        const alt = 26
        const x = scalePoint({ domain: paylar.map(String), range: [sol + 24, width - 24] })
        const y = scaleLinear({ domain: [enAz - bosluk, enCok + bosluk], range: [yukseklik - alt, 10], nice: true })
        const ciziler = y.ticks(4)
        // Eksen etiketlerinin ondalık sayısı aralığa göre: 95,5 / 96,0 / 96,5 gibi yarım puanlık aralıklar
        // 0 ondalıkla yazılırsa iki çizgi de "96" görünür. Adım (yüzde puanı) 1'den küçükse ondalık eklenir.
        const adim = ciziler.length > 1 ? Math.round((ciziler[1] - ciziler[0]) * 100 * 1e6) / 1e6 : 1
        const basamak = Math.max(0, Math.ceil(-Math.log10(adim) - 1e-9))
        const x0 = x('0') ?? 0
        // m000 değer etiketleri: değeri yüksek olan noktanın üstüne, düşük olanın altına yazılır,
        // böylece etiket diğer mimarinin çizgisine ya da noktasına binmez.
        const anaDegerler = mimariler.map((m) => deney[m].find((n) => n.pay === 0)?.[metrik] ?? 0)
        const enYuksekAna = Math.max(...anaDegerler)
        return (
          <svg width={width} height={yukseklik} role="img"
            aria-label={`Paya göre ${metrik === 'map50' ? 'mAP50' : 'mAP50-95'} grafiği`}>
            <rect x={x0 - 24} y={6} width={48} height={yukseklik - alt - 2} rx={10} fill="#eef7f0" />
            {ciziler.map((t) => (
              <g key={t}>
                <line x1={sol} x2={width - 8} y1={y(t)} y2={y(t)} stroke="#ececE9" />
                <text x={sol - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill="#9a9f9b">{yuzde(t, basamak)}</text>
              </g>
            ))}
            {paylar.map((p) => (
              <text key={p} x={x(String(p))} y={yukseklik - 6} textAnchor="middle" fontSize={11}
                fill={p === 0 ? '#2b7a49' : '#9a9f9b'} fontWeight={p === 0 ? 650 : 400}>{payEtiketi(p)}</text>
            ))}
            {mimariler.map((m) => {
              const noktalar = deney[m]
              const renk = MIMARI_RENK[m] ?? '#4c7bd9'
              return (
                <Group key={m}>
                  <LinePath data={noktalar} x={(n) => x(String(n.pay)) ?? 0} y={(n) => y(n[metrik])}
                    curve={curveMonotoneX} stroke={renk} strokeWidth={2} />
                  {noktalar.map((n) => (
                    <g key={n.id}>
                      <circle cx={x(String(n.pay))} cy={y(n[metrik])} r={n.pay === 0 ? 5 : 3.5}
                        fill={n.pay === 0 ? renk : '#fff'} stroke={renk} strokeWidth={2} />
                      {n.pay === 0 && (
                        <text x={(x('0') ?? 0) + 9} y={y(n[metrik]) + (n[metrik] === enYuksekAna && mimariler.length > 1 ? -8 : 14)}
                          fontSize={11} fontWeight={600} fill={renk}
                          stroke="#fff" strokeWidth={3} strokeLinejoin="round" paintOrder="stroke">{yuzde(n[metrik])}</text>
                      )}
                    </g>
                  ))}
                </Group>
              )
            })}
          </svg>
        )
      }}
    </ParentSize>
  )
}

export function MimariLejanti({ mimariler }: { mimariler: string[] }) {
  return (
    <div className="lejant">
      {mimariler.map((m) => (
        <span key={m}><i style={{ background: MIMARI_RENK[m] ?? '#4c7bd9' }} />{modelAdi(m)}</span>
      ))}
    </div>
  )
}

/* ---------- Eğitim eğrileri ---------- */
export interface EgriSerisi { ad: string; renk: string; degerler: number[]; kesikli?: boolean }

export function EgriGrafigi({ seriler, yukseklik = 240 }: { seriler: EgriSerisi[]; yukseklik?: number }) {
  const uzunluk = Math.max(...seriler.map((s) => s.degerler.length), 2)
  return (
    <ParentSize debounceTime={50}>
      {({ width }) => {
        if (width < 50) return <div style={{ height: yukseklik }} />
        const sol = 40
        const alt = 24
        const x = scaleLinear({ domain: [1, uzunluk], range: [sol, width - 10] })
        const y = scaleLinear({ domain: [0, 1], range: [yukseklik - alt, 8] })
        return (
          <svg width={width} height={yukseklik} role="img" aria-label="Epoch'a göre eğitim eğrileri">
            {[0, 0.25, 0.5, 0.75, 1].map((t) => (
              <g key={t}>
                <line x1={sol} x2={width - 10} y1={y(t)} y2={y(t)} stroke="#ececE9" />
                <text x={sol - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill="#9a9f9b">{yuzde(t, 0)}</text>
              </g>
            ))}
            {[1, 25, 50, 75, 100, 125, 150].filter((e) => e <= uzunluk).map((e) => (
              <text key={e} x={x(e)} y={yukseklik - 6} textAnchor="middle" fontSize={11} fill="#9a9f9b">{e}</text>
            ))}
            {seriler.map((s) => (
              <LinePath key={s.ad} data={s.degerler} x={(_, i) => x(i + 1)} y={(d) => y(d)}
                stroke={s.renk} strokeWidth={1.8} strokeDasharray={s.kesikli ? '4 3' : undefined} />
            ))}
          </svg>
        )
      }}
    </ParentSize>
  )
}
