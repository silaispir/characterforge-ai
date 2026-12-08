# Gemini çizim bağlantısı — kullanıcıya ait anahtar

Gemini artık tek karakter atölyesinde ve oyun projesi üretim hattında kullanılabilir. Her kullanıcı API anahtarını kendi sekmesindeki parola alanına girer. İstek sunucuya `X-Gemini-Api-Key` başlığıyla, oradan yalnızca Google'a `x-goog-api-key` başlığıyla iletilir. Anahtar varsayılan olarak sessionStorage içinde, “Bu cihazda hatırla” seçilirse localStorage içinde tutulur. Karakter pencereleri hatırlanan anahtarı paylaşır. Anahtar proje kaydına, ZIP dosyasına, sunucuya veya günlüklere kaydedilmez. “Anahtarı unut” tarayıcı kaydını siler. Aynı anahtar tekrar kullanılabilir. Gemini görselleri için sunucudaki GEMINI_API_KEY alanı kullanılmaz; sahibin anahtarına otomatik geçiş yoktur.

Üretim ücreti kullanıcının anahtarının bağlı olduğu Google projesine yansır. Uygulamanın kullanıcıdan API kredisi tahsil ettiği bir ödeme sistemi yoktur. Yerel ücretsiz motor varsayılan olarak korunur. Eski OpenAI sağlayıcısı ayrı bir özelliktir ve sunucudaki OPENAI_API_KEY ayarını kullanır; Gemini onun anahtarını kullanmaz.

## Çalıştırma

```powershell
npm run setup:images
npm start
```

`setup:images` yalnızca Python ortamını ve Pillow'u hazırlar; diffusion modeli indirmez. Görsel işleme kontrolü ücretli API isteğinden önce yapılır. Model ayarları `.env.example` içindedir:

```dotenv
GEMINI_IMAGE_MODEL=gemini-3.1-flash-image
GEMINI_PLAN_MODEL=gemini-3.1-flash-lite
```

Anahtar bu dosyaya konmaz. Google AI Studio'da kullanıcının kendi projesinin görsel model erişimi, faturalandırması ve kullanım sınırları etkin olmalıdır. API model erişimi ve ücretleri Google'a bağlıdır; uygulama ücretsiz görsel kotası vaat etmez.

## Tek karakter atölyesi

Üretim motorundan **Gemini çizim · Kendi anahtarın** seç. Anahtarı gir, 1 çizim veya üç yön adayı için 3 isteği onayla. PNG referansıyla düzenleme desteklenir. Gemini PNG/JPEG/WebP yanıtı yerelde PNG/alfa olarak hazırlanır. Beyaz fon yalnızca kenara bağlı beyaz pikseller temizlenerek ayrılır; saç, beyaz giysi ve ekipman kenarlarını incele. Üç yön modu ayrıca görünür parça katmanlarını ve tahmini rig'i hazırlar; bu rig profesyonel anatomik segmentasyon değildir.

## Oyun projesi

[Proje üretim akışı](PROJECT.md), hikâye ve referanstan kadro planı; ardından karakter çizimleri ve gerçek AI pozlarından oluşan animasyon sheet'leri üretir. Güç kliplerindeki efektler karelere işlenir. Yerel tek-görsel mesh animasyonu bu akışın yerine kullanılmaz.

Başarısız bir istekte otomatik tekrar veya başka bir sağlayıcıya geçiş yapılmaz. Birden çok isteğin bir kısmı tamamlanmışsa önceki istekler ücretlenmiş olabilir. Proje akışı tamamlanan varlıkları tarayıcıda saklar ve yalnızca açık kullanıcı isteğiyle eksiklerden devam eder.

## Test kapsamı

Anahtar ayrımı, iki farklı kullanıcının ödeme başlıkları, ücret onayı, 1/3 görsel sayısı, işleme eksikliğinde API'ye gitmeme, yarım işte durma, JSON plan, sprite ayırma ve ZIP akışı test edildi. Gerçek Gemini anahtarı bulunmadığı için bu oturumda Google'dan ücretli görsel alınmadı. Gerçek modelin sanat/animasyon kalitesi ve Unity Editor derlemesi hâlâ doğrulanmalıdır.

Kaynaklar: [Google fiyatlandırması](https://ai.google.dev/gemini-api/docs/pricing), [Görsel üretimi](https://ai.google.dev/gemini-api/docs/generate-content/image-generation), [Yapılandırılmış yanıtlar](https://ai.google.dev/gemini-api/docs/generate-content/structured-output).


## Yerel bağlantı ve tanılama (v0.15)

Yerel atölye: `npm start`, ardından `http://127.0.0.1:4317/project.html`.
Anahtar yapıştırmak yalnızca model bilgisi isteği gönderir; çizim üretmez ve görsel kotasını doğrulamaz.

Node 22.15 ağ proxy ortam değişkenlerini yerleşik fetch içinde otomatik kullanmaz.
Sunucu `undici` EnvHttpProxyAgent ile mevcut HTTP_PROXY, HTTPS_PROXY ve NO_PROXY ayarlarını kullanır.
TLS doğrulaması korunur, başarısız ücretli istekler otomatik tekrarlanmaz.
Bağımlılıklar `npm install` ile kurulur. Yalnızca yerel ağ bileşenini ayrı kurmak gerekirse:
`npm install --prefix .local/network-runtime --no-audit --no-fund undici@7.30.5`.

`CF_DIAGNOSTICS=1` ile başlatılan yerel sunucu yalnızca istek yolu, HTTP durumu ve güvenli hata kodunu gösterir.
Anahtar, istek gövdesi veya ham Google hata içeriği yazdırılmaz.
Google HTTP 400 içindeki API_KEY_INVALID bilgisi artık model hatası yerine anahtar hatası olarak gösterilir.
