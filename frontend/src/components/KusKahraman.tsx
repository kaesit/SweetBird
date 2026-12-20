// Genel Bakış'ın sol tarafındaki kuş görseli. Kuş, kendi YOLOv10n modelimizin bulduğu kutuyla
// SAM 2.1'e kestirilmiş gerçek bir fotoğraftır (backend/scripts/kus_gorselleri.py).
// Koordinatlar kuş PNG'sinin (1671×1400) piksel düzlemindedir; etiketler görseldeki boş bölgelere
// (başın üstü, sırtın üstü, göğsün altı, kuyruğun altı) yerleşir ki kuş olabildiğince büyük görünsün.

export interface Isaret {
  /** Kuş görseli üzerindeki nokta (PNG pikseli) */
  px: number
  py: number
  /** Etiketin konumu ve hizası */
  lx: number
  ly: number
  hiza: 'start' | 'end'
  /** Çizginin etikete bağlandığı nokta */
  cx: number
  cy: number
  baslik: string
  deger: string
  birim: string
  durum: string
}

function IsaretCiz({ n }: { n: Isaret }) {
  return (
    <g className="belir">
      <line x1={n.px} y1={n.py} x2={n.cx} y2={n.cy} stroke="#141816" strokeOpacity={0.28} strokeWidth={4} />
      <circle cx={n.cx} cy={n.cy} r={9} fill="#141816" fillOpacity={0.35} />
      <circle cx={n.px} cy={n.py} r={46} fill="#ffffff" fillOpacity={0.4} />
      <circle cx={n.px} cy={n.py} r={20} fill="#fffbe9" stroke="#ffffff" strokeWidth={9} />
      <text x={n.lx} y={n.ly} textAnchor={n.hiza} fontSize={62} fill="#3a3f3c" fontWeight={560}>{n.baslik}</text>
      <text x={n.lx} y={n.ly + 126} textAnchor={n.hiza} fontSize={126} fill="#141816" fontWeight={600} letterSpacing={-5}>
        {n.deger}
        {n.birim && <tspan fontSize={58} fill="#565c58" fontWeight={450} dx={18} letterSpacing={0}>{n.birim}</tspan>}
      </text>
      <text x={n.lx} y={n.ly + 204} textAnchor={n.hiza} fontSize={54} fill="#979c98">{n.durum}</text>
    </g>
  )
}

export function KusKahraman({ isaretler, not }: { isaretler: Isaret[]; not: string }) {
  return (
    <div className="kahraman">
      <svg viewBox="-70 -390 1810 2090" preserveAspectRatio="xMidYMid meet" role="img"
        aria-label="Kızılgerdan fotoğrafı ve ana modelin metrikleri">
        <defs>
          <linearGradient id="alt-solma" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0.76" stopColor="#fff" />
            <stop offset="1" stopColor="#fff" stopOpacity={0.25} />
          </linearGradient>
          <mask id="kus-maske" maskContentUnits="objectBoundingBox">
            <rect width="1" height="1" fill="url(#alt-solma)" />
          </mask>
          <filter id="isik-bulanik" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="130" />
          </filter>
          {/* Siluetin hemen çevresinde yumuşak beyaz hale */}
          <filter id="hale" x="-20%" y="-20%" width="140%" height="140%">
            <feMorphology in="SourceAlpha" operator="dilate" radius="10" result="genis" />
            <feGaussianBlur in="genis" stdDeviation="26" result="bulanik" />
            <feFlood floodColor="#ffffff" floodOpacity="0.95" />
            <feComposite in2="bulanik" operator="in" />
          </filter>
          <filter id="golge-bulanik" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="40" />
          </filter>
        </defs>

        {/* Renkli ışıma: kuşun arkasında bulanık ışık lekeleri */}
        <g filter="url(#isik-bulanik)" opacity={0.62}>
          <circle cx="520" cy="480" r="430" fill="#ffc2a6" />
          <circle cx="1240" cy="880" r="460" fill="#b9cdff" />
          <circle cx="780" cy="1180" r="360" fill="#ffd9b0" />
          <circle cx="1330" cy="230" r="260" fill="#e3d3ff" />
          <circle cx="300" cy="900" r="260" fill="#ffc6d9" />
        </g>
        <ellipse cx="740" cy="1420" rx="430" ry="46" fill="#bfc3ba" opacity={0.55} filter="url(#golge-bulanik)" />

        <image href="/kus/kizilgerdan.png" x={0} y={0} width={1671} height={1400} filter="url(#hale)" opacity={0.75} />
        <image className="belir" href="/kus/kizilgerdan.png" x={0} y={0} width={1671} height={1400} mask="url(#kus-maske)" />

        {isaretler.map((n) => <IsaretCiz key={n.baslik} n={n} />)}
      </svg>

      <p className="kahraman-not">{not}</p>
      <div className="kahraman-kunye">
        Fotoğraf: Francis C. Franklin ·{' '}
        <a href="https://commons.wikimedia.org/wiki/File:Erithacus_rubecula_with_cocked_head.jpg" target="_blank" rel="noreferrer">CC BY-SA 3.0</a>
      </div>
    </div>
  )
}
