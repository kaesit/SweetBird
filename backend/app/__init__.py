"""
Sweet Bird arka ucu: mimariye genel bakış.

MİMARİ: İSTEMCİ-SUNUCU + KATMANLI MİMARİ
----------------------------------------
Sistem iki parçadan oluşur: tarayıcıda çalışan ön yüz (frontend/, React) ve bu paket (FastAPI).
Aralarında yalnızca HTTP/JSON vardır; ön yüz veritabanını da modeli de bilmez.

    Sunum katmanı      frontend/src            ekranlar
                       main.py                 HTTP uç noktaları (istek doğrulama, durum kodları)
    İş mantığı katmanı analiz.py               fotoğraf -> tespit -> kayıt akışı
                       karsilastirma.py        ana model ile pay modellerinin karşılaştırması
    Veri / altyapı     gozlem_deposu.py        SQLite
                       turler.py, model_kaydi.py   species.csv ve JSON dosyaları
                       tespit.py               YOLO modeli (Ultralytics)
                       inaturalist.py          GBIF web servisi
                       foto.py                 görüntü ve EXIF işlemleri

Bağımlılık yönü yukarıdan aşağıdır: depo servisi bilmez, servis de FastAPI'yi bilmez. Bu yüzden
servisler sunucu çalışmadan da çağrılıp sınanabilir.

Neden mikro hizmet değil?
    Ekip iki kişi, tek iş alanı ve tek veritabanı var. Mikro hizmetler her parçanın ayrı dağıtılmasını,
    ayrı izlenmesini ve ağ üzerinden konuşmasını gerektirir; bu ölçekte karşılığı olmayan bir maliyettir
    (KISS, YAGNI). Ön yüz ve arka uç ayrı geliştirilir ve yerelde iki süreç olarak çalışır; canlıda ise
    tek Docker kapsayıcısında birlikte dağıtılır. Doğru adı: modüler monolit.

TASARIM DESENLERİ (yalnızca kodda gerçekten bulunanlar)
-------------------------------------------------------
    Adapter      tespit.py          UltralyticsTespitEdici, kütüphanenin arayüzünü bizimkine çevirir
    Strategy     analiz.py          model, istek anında ortak arayüz üzerinden seçilir
    Facade       analiz.py          analiz_et(), dört alt sistemi tek çağrının arkasında toplar
    Repository   gozlem_deposu.py   SQL tek sınıfta durur (GoF deseni değil, mimari desen)
    Önbellek     inaturalist.py     GBIF yanıtları bellekte tutulur (Caching Proxy ile aynı amaç)
    Template Method   frontend/src/components/GozlemKatmani.ts   Leaflet karo akışının createTile adımı

    Singleton bilerek listede yok: nesneler uygulama açılışında birer kez kurulur (main.py) ama sınıflar
    ikinci bir örneği engellemez. Tek örnek olmaları sınıfın değil, kuran kodun kararıdır; testte ayrı
    bir örnek kurulabilir.

TASARIM İLKELERİ
----------------
    SRP   Her modülün değişmek için tek nedeni var: SQL -> gozlem_deposu, EXIF -> foto, GBIF -> inaturalist.
    OCP   Yeni bir çıkarım motoru (ör. ONNX Runtime) yeni bir sınıftır; servisler değişmez.
    LSP   Her TurTespitEdici aynı sözleşmeye uyar: görüntü + eşik alır, piksel cinsinden list[Tespit] döner.
    ISP   TurTespitEdici tek metotludur; onu kullananlar ihtiyaç duymadıkları bir metoda bağlanmaz.
    DIP   AnalizServisi ve KarsilastirmaServisi YOLO sınıfına değil TurTespitEdici arayüzüne bağlıdır.
          Somut sınıfın adı yalnızca nesnelerin kurulduğu main.py'de geçer.
    DRY   Yollar ve sınırlar config.py'de, yükleme doğrulaması main._foto_oku'da tek yerdedir.
    Low coupling / high cohesion   Servisler bağımlılıklarını kurucudan alır, global değişken kullanmaz.

BİLİNEN SINIRLAR
----------------
    * Tek süreç: model başına bir kilit var, aynı modele gelen istekler sıraya girer.
    * SQLite tek makinede çalışır. Birden çok sunucu gerekirse veritabanı değişir; SQL yalnızca
      GozlemDeposu'nda olduğundan değişiklik o sınıfta kalır. Fotoğraflar da ortak bir depoya taşınmalıdır.
    * Depo için ayrı bir arayüz yok: AnalizServisi somut GozlemDeposu sınıfını alır. Tek gerçekleştirim
      olduğu sürece ek soyutlama gereksizdir (YAGNI); ikincisi gelince TurTespitEdici gibi bir Protocol
      çıkarılır.

Çalıştırma (SweetBird klasöründen):
    pip install -r backend/requirements.txt
    python -m uvicorn app.main:app --app-dir backend --port 8000
    cd frontend && npm install && npm run dev        # ikinci terminal, http://localhost:5173
"""
