# Sweet Bird

COCO üzerinde önceden eğitilmiş YOLOv8n ve YOLOv10n modellerinin, bölgesel 25 kuş türü için ek eğitimle
uzmanlaştırıldığı kuş tespit platformu. Hedef: hobi olarak fotoğraf çekenleri iNaturalist gibi vatandaş bilimi
platformlarıyla buluşturmak ve bu platformlara tür etiketli veri sağlamak.

Lokalde iki sunucuyla (Vite + FastAPI), canlıda Render'da tek Docker servisiyle çalışır.

## Klasör yapısı

```
SweetBird/
├─ Dockerfile                  Canlı ortam: ön yüz derleme + FastAPI (tek kapsayıcı)
├─ render.yaml                 Render Blueprint: web servisi + kalıcı disk
├─ species.csv                 25 tür: sınıf no, Latince, Türkçe, İngilizce ad
├─ yolo_modelleri_m000/        Ana modeller (tespitte kullanılan)
├─ yolo_modelleri_pay/         Pay deneyi modelleri (yalnızca karşılaştırma için)
├─ backend/                    Python · FastAPI
│  ├─ app/
│  │  ├─ main.py               API uç noktaları
│  │  ├─ config.py             Yollar ve ayarlar
│  │  ├─ turler.py             Tür kataloğu
│  │  ├─ model_kaydi.py        Model metrikleri ve pay deneyi
│  │  ├─ tespit.py             TurTespitEdici arayüzü + Ultralytics gerçekleştirimi
│  │  ├─ analiz.py             Fotoğraf → tespit → kayıt akışı
│  │  ├─ foto.py               EXIF okuma ve EXIF'siz kaydetme
│  │  ├─ gozlem_deposu.py      SQLite gözlem deposu
│  │  ├─ inaturalist.py        iNaturalist gözlemleri (GBIF üzerinden): en çok görüldüğü yerler, konum payı
│  │  ├─ karsilastirma.py      Ana model ile pay modellerinin aynı fotoğrafta karşılaştırması
│  │  └─ data/                 model_metrics.json · tur_inat.json (iNaturalist ve GBIF kimlikleri, tür fotoğrafları)
│  ├─ scripts/
│  │  ├─ extract_metrics.py    .pt dosyalarındaki metrikleri JSON'a çıkarır
│  │  └─ kus_gorselleri.py     Genel Bakış'taki kuş PNG'lerini üretir (YOLO + SAM 2.1)
│  └─ requirements.txt
└─ frontend/                   React · TypeScript · Vite · visx
   ├─ public/kus/              kizilgerdan.png (Genel Bakış'taki kuş)
   ├─ public/ornek/            kizilgerdan.jpg (Eğitim Laboratuvarı'nın örnek fotoğrafı)
   ├─ src/pages/               Sayfalar (Genel Bakış, Tespit, Gözlem Defteri, Türler, Modeller, Laboratuvar, Doküman)
   └─ src/components/          Grafikler, tür haritası (TurHaritasi.tsx) ve ısı katmanı (GozlemKatmani.ts)
```

## Canlıya alma (Render)

Canlıda tek bir Docker servisi çalışır: `Dockerfile` önce ön yüzü derler, sonra FastAPI hem `/api` uç noktalarını
hem de derlenmiş arayüzü (`frontend/dist`) sunar. Ayarlar `render.yaml` dosyasındadır (Blueprint, **ücretsiz plan**).

Ücretsiz planın sınırları ve alınan önlemler:

- **512 MB bellek:** `SWEETBIRD_DUSUK_BELLEK=1` iken Eğitim Laboratuvarı'nın pay modelleri bellekte tutulmaz;
  her karşılaştırmada sırayla yüklenip bırakılır. `OMP_NUM_THREADS=1` PyTorch'un bellek kullanımını düşürür.
- **Kalıcı disk yok:** gözlemler `SWEETBIRD_DEPOLAMA` (`/tmp/sweetbird`) altına yazılır ve servis yeniden
  başladığında ya da yeniden dağıtıldığında silinir. Kalıcı kayıt için ücretli plan + disk gerekir.
- **Uyku:** 15 dakika istek gelmezse servis uyur; sonraki ilk istek yaklaşık 1 dakika sürer.

```bash
docker build -t sweetbird .
docker run -p 8000:8000 -m 512m -e SWEETBIRD_DUSUK_BELLEK=1 -e OMP_NUM_THREADS=1 sweetbird
```

## Dokümantasyon

- **Dokümantasyon sayfası:** http://localhost:5173/#/dokuman — uç noktalar, örnek kodlar (cURL, JavaScript, Python),
  canlı istek gönderme, veri modelleri, hata kodları, model kartı ve bilinen sınırlamalar.
- **API test arayüzü (Swagger):** http://localhost:8000/docs

## Görsel kaynağı

Genel Bakış'taki kızılgerdan, "Erithacus rubecula with cocked head" fotoğrafından (Francis C. Franklin,
[CC BY-SA 3.0](https://commons.wikimedia.org/wiki/File:Erithacus_rubecula_with_cocked_head.jpg)) üretildi:
kuşun kutusunu kendi YOLOv10n m000 modelimiz buldu (%96,1 Erithacus rubecula), SAM 2.1-B bu kutuyla kuşu arka
plandan ayırdı. Türetilen PNG ve örnek fotoğraf da CC BY-SA 3.0 lisanslıdır; arayüzde kaynak belirtilir.

```bash
python backend/scripts/kus_gorselleri.py <foto.jpg> <sam2.1_b.pt> frontend/public/kus
```

## Çalıştırma (lokal)

Gereksinimler: Python 3.11+, Node 20+.

```bash
pip install -r backend/requirements.txt
```

```bash
python -m uvicorn app.main:app --app-dir backend --port 8000
```

İkinci bir terminalde:

```bash
cd frontend && npm install && npm run dev
```

Tarayıcıda **http://localhost:5173** açılır. Vite, `/api` isteklerini 8000 portundaki FastAPI'ye yönlendirir.
API dokümanı: http://localhost:8000/docs

Model metrikleri `.pt` dosyalarından bir kez çıkarılıp JSON olarak saklanır. Modeller değişirse yeniden üretin:

```bash
python backend/scripts/extract_metrics.py
```

## API

| İstek | Açıklama |
|---|---|
| `GET /api/ozet` | Genel Bakış sayfasının tüm verisi |
| `GET /api/turler` | 25 tür, tespit sayıları, iNaturalist gözlem sayıları ve tür fotoğrafı |
| `GET /api/turler/{id}/dagilim` | Türün en çok görüldüğü ülkeler ve şehirler/ilçeler: gözlem sayısına ve kuşlar içindeki paya göre |
| `GET /api/turler/{id}/bolge` | `enlem`, `boylam`: noktanın ilçe/il/ülkesinde türün payı ve sırası, 50 km çevredeki gözlem sayısı |
| `GET /api/modeller` | 10 modelin metrikleri ve pay deneyi |
| `GET /api/modeller/{id}/egri` | Bir modelin 150 epoch'luk eğitim eğrileri |
| `POST /api/tespit` | `foto` (dosya), `model` (`yolov8n`/`yolov10n`), `guven` (0,05–0,95) |
| `GET /api/gozlemler` | Son analizler |
| `GET /api/gozlemler/{id}/foto` | Analiz edilen fotoğrafın EXIF'siz kopyası |
| `PATCH /api/gozlemler/{id}/konum` | Konumsuz fotoğrafa haritada işaretlenen konumu kaydeder |
| `GET /api/gozlem-defteri` | Sayfalı gözlem listesi (`adet`, `atla`, `sinif_id` filtresi) |
| `GET /api/gozlemler.csv` | Gözlemleri iNaturalist içe aktarma sütunlarıyla CSV olarak indirir |
| `DELETE /api/gozlemler/{id}` | Gözlemi ve saklanan fotoğrafını kalıcı olarak siler |
| `POST /api/karsilastir` | Aynı fotoğrafı ana model ve 4 pay modeliyle çalıştırır (kaydedilmez) |

## Neden m000 modelleri?

Pay modellerinde eğitim kutularının **alanı** %5 ve %10 büyütülüp küçültüldü. Modellerin içine kayıtlı doğrulama
sonuçlarına göre (150 epoch, 640 px, tohum 0):

| Model | Pay | mAP50 | mAP50-95 |
|---|---|---|---|
| YOLOv8n | −%10 | 95,5 | 73,2 |
| YOLOv8n | −%5 | 95,9 | 80,3 |
| **YOLOv8n** | **m000** | **95,7** | **84,7** |
| YOLOv8n | +%5 | 95,9 | 80,4 |
| YOLOv8n | +%10 | 95,5 | 74,1 |
| YOLOv10n | −%10 | 95,5 | 73,3 |
| YOLOv10n | −%5 | 95,7 | 80,8 |
| **YOLOv10n** | **m000** | **96,0** | **85,3** |
| YOLOv10n | +%5 | 96,2 | 80,8 |
| YOLOv10n | +%10 | 95,8 | 74,9 |

Kuşu bulma oranı (mAP50) neredeyse değişmiyor; kutunun kuşa ne kadar sıkı oturduğunu ölçen mAP50-95 ise pay
büyüdükçe 4–12 puan düşüyor.

> Not: Her model kendi (aynı payla değiştirilmiş) doğrulama setinde ölçüldü. Tamamen adil bir karşılaştırma için
> hepsinin m000 doğrulama setinde yeniden değerlendirilmesi gerekir.

## Tasarım kararları

- **Adapter / arayüz:** Model `TurTespitEdici` arayüzünün arkasında. Lokalde Ultralytics (`.pt`) kullanılıyor;
  Render'da bellek kısıtı nedeniyle ONNX Runtime gerçekleştirimi aynı arayüzle takılabilir.
- **Gizlilik:** Fotoğraftaki EXIF'ten çekim tarihi ve GPS okunup kayda yazılır, saklanan kopya EXIF'siz kaydedilir.
- **Tekrar analiz:** Dosyanın SHA-256 özeti saklanır; aynı fotoğraf yeniden gönderilirse yeni gözlem açılmaz,
  mevcut kayıt yeni model ve eşikle güncellenir (yanıtta `yeniden_analiz: true`).
- **Düşük güven:** %50'nin altındaki tespitler kesikli çerçeveyle gösterilir ve doğrulama önerilir. Model yalnızca
  kuşlarla eğitildiği için kuş olmayan fotoğraflarda düşük güvenli yanlış tespitler görülebilir.

## Tür haritası ve Eğitim Laboratuvarı

- **Tür haritası (Tespit ve Türler sayfaları):** Altlık OpenStreetMap ya da OpenTopoMap (arazi). Isı katmanını
  kendimiz çiziyoruz (`frontend/src/components/GozlemKatmani.ts`): GBIF'ten iNaturalist veri setinin hücre bazında
  gerçek sayıları vektör karo olarak gelir. Her hücre Gauss çekirdeğiyle toplanır (çekirdek yoğunluk kestirimi) ve
  ekranın gerçek piksel yoğunluğunda, tek bir renk ölçeğiyle piksel piksel boyanır; CSS bulanıklığı kullanılmaz.
  - *Yoğunluk:* hücredeki gözlem sayısı, log ölçek; kırmızı = görünen alandaki en yoğun hücreler.
  - *Pay:* hücredeki kuş gözlemlerinin yüzde kaçı bu tür. Az gözlemli hücreler ampirik Bayes büzmesiyle ortalamaya
    çekilir: `(tür + 100·p0) / (kuş + 100)`. Böylece birkaç kayıtlı bir ada "parlamaz".
- **En çok nerede görülüyor?** Türün en çok gözlendiği ülkeler ve şehirler/ilçeler (GADM 2. düzey) veriden çıkar,
  sabit bir liste yoktur. "En çok gözlem" ham sayıyı, "En yüksek pay" ise kuşlar içindeki payı sıralar
  (en az 1.000 / 10.000 kuş gözlemi şartıyla).
- **Konum kararı:** Fotoğrafta GPS varsa o nokta, yoksa haritada tıklanan nokta için ilçe → il → ülke düzeyinde pay ve
  sıra gösterilir: "Napoli: kuş gözlemlerinin %15,4 kadarı kaya güvercini · 1. sırada".
  Sayımlar iNaturalist'in GBIF'e aktardığı açık lisanslı gözlemlerden yapılır; servisler ücretsiz ve anahtarsızdır.
- **Eğitim Laboratuvarı:** Pay modelleri yalnızca istatistik olarak değil, "böyle eğitilmez" örneği olarak gösterilir:
  aynı fotoğrafta beş modelin kutusu üst üste çizilir, IoU oyun alanı neden mAP50-95'in düştüğünü anlatır.
  Örnek sonuç (YOLOv10n, kızılgerdan): +%10 modeli kutuyu %10,9 büyük, −%10 modeli %9,3 küçük çiziyor;
  güvenleri ise ana modelle neredeyse aynı.

> Deploy notu: Laboratuvar pay modellerini de çalıştırdığı için bellek kullanımını artırır. Düşük bellek modunda
> (`SWEETBIRD_DUSUK_BELLEK=1`) bu modeller sırayla yüklenip bırakılır. Daha fazla tasarruf için modeller ONNX'e
> çevrilebilir.
