# Vercel yayın sürümü — v0.11

v0.15: Kullanıcının yayını kaldırma isteği nedeniyle `vercel.json` içindeki `git.deploymentEnabled` false. GitHub kod güncellemeleri otomatik yayın başlatmaz. Aşağıdaki bilgiler önceki yayın yapılandırmasını ve geçmiş doğrulamaları anlatır.
GitHub ana dalı Vercel projesine bağlanır. `npm run build`, statik proje atölyesini ve Unity oluşturucusunu `dist` içine hazırlar. `/api/*` istekleri tek Node.js 22 fonksiyonuna yönlenir. Fonksiyon en fazla 300 saniye çalışır.

## Yayında çalışan akış

- Kendi Gemini anahtarınla hikâye/referans → AI kadro planı → karakter PNG → her hareket için sekiz AI pozu.
- Sharp ile JPEG/WebP/PNG normalleştirme, kenara bağlı beyaz zemini temizleme ve 4 × 2 sheet ayırma. Gerçek alfa kanalı korunur. Bu işlem insan anatomisini veya hareket kalitesini doğrulamaz.
- Büyük görsel yanıtları parça parça iletilir; fonksiyon yanıtı tek tampon olarak gönderilmez.
- Referans gereken durumda tarayıcıda küçültülür. JSON istek üst sınırı 4 MiB; sınıra uymayan istek Google'a gönderilmeden reddedilir.
- Unity ZIP'i tarayıcıda hazırlanır. Tüm proje görselleri dışa aktarım için sunucuya yeniden yüklenmez.
- Kayıtlar yalnızca kullanılan tarayıcıda IndexedDB'de tutulur. Yerel uygulamadaki kayıtlar başka bir alan adına otomatik taşınmaz. API anahtarı kayda veya ZIP'e girmez; sayfa kapanınca temizlenir.
- Bilgisayardaki ücretsiz diffusion motoru Vercel'e kurulmaz. Yerel sürümde kullanılmaya devam eder. Web sürümü kullanıcının kendi Gemini hesabını kullanır; sunucu sahibinin anahtarına geri düşmez.

## Örnek oyun

“Bu senaryoyu dene”, Luna, Sera, Aras ve Veyra hikâyesini, karakter başına iki hareketi (yürüyüş ve özgün güç kullanımı) ve dört karakterin referanslarını forma yükler. Görünen dört konsept önceki görsellerdir; uygulamanın Gemini çıktısı diye sunulmaz. Düğme API çağrısı yapmaz. Plan hazırlama ve görsel üretim ayrı kullanım onayı ister.

## Kontroller ve sınırlar

4 Aralık 2026 canlı uygulama testi: gerçek kullanıcı anahtarıyla Gemini metin çağrısı başarılı oldu. “Ay Kristali: Anıların Sınırı” planı Luna, Sera, Aras ve Veyra için toplam sekiz klip ve dört güç üretti; on iki görsel isteği planlandı. İlk gerçek görsel çağrısı Google HTTP 429 kota/istek sınırı hatasıyla durdu. Sıfır görsel yanıtı alındı, otomatik yeniden deneme ve sağlayıcı değişimi yapılmadı. Bu nedenle bu test gerçek çizim veya animasyon kalitesinin kabulü değildir. Plan kullanıcının tarayıcısına kaydedildi; test sonrası anahtar sekmeden temizlendi. Anahtar repoya, Vercel ortamına veya proje kaydına yazılmadı.

Node testleri, bulut alan adı/kaynak denetimi, müşteriye ait anahtar zorunluluğu, AQ anahtar biçimi, büyük yanıt akışı, alfa temizleme ve tarayıcı/Node Unity paket uyumunu kapsar. Sharp'ın yerel kurulumuna erişim kısıtlı olduğundan yerel testte yerel Sharp testi atlanır; GitHub Actions Sharp kurup bu testi zorunlu çalıştırır. Mevcut Python/Pillow testleri ayrıca korunur.

Anahtar, model kotası veya Google ödeme erişimi olmadan gerçek görsel kalitesi doğrulanmış sayılmaz. Unity Editor ve ticari oyun kabulü henüz doğrulanmadı. Kullanıcı hesapları, abonelik/ödeme sistemi ve sunucuda proje arşivi bu sürümde yoktur.

Resmî altyapı belgeleri:
- https://vercel.com/docs/functions/limitations
- https://vercel.com/docs/functions/runtimes/node-js
- https://vercel.com/docs/functions/streaming-functions
- https://aistudio.google.com/docs/api-key
