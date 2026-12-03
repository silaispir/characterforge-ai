# Gemini bağlantısı — hazırlık

Gemini için sunucu tarafında REST bağlantı modülü eklendi (`server/gemini.mjs`). Anahtar URL'ye veya tarayıcıya konmaz; istek sunucudan `x-goog-api-key` başlığıyla gider. Hata ayrıntıları temizlenir, otomatik tekrar veya başka sağlayıcıya geçiş yapılmaz. Dört bağlantı testi sahte servis yanıtlarıyla geçti. Gerçek Gemini üretimi çalıştırılmadı; bu bilgisayarda Gemini anahtarı henüz yok.

**Bu hazırlık, arayüzde çalışan bir Gemini çizim motoru entegrasyonu değildir.** Görsel üretimin ücretli olması nedeniyle metin desteği / görsel üretimi kapsamı kullanıcı yanıtını bekliyor. Mevcut üretim motoru ve varsayılanlar değiştirilmedi; ücretli istek gönderilmedi.

4 Aralık 2026'da Google'ın resmi fiyatlandırması kontrol edildi. `gemini-3.1-flash-lite` metin giriş/çıkışı için ücretsiz katman sunuyor. Görsel üreten Gemini modellerinin ücretsiz katman alanı ise "Not available" olarak listeleniyor. AI Studio veya Gemini uygulamasındaki erişim, API görsel kotasının da ücretsiz olduğunu göstermez. Ücretsiz katman kullanılabilirliği, kota ve proje faturalandırma durumunu Google AI Studio'dan kontrol et.

Bilgisayarındaki `.env` dosyasına daha sonra anahtar eklemek için:

```dotenv
GEMINI_API_KEY=
GEMINI_TEXT_MODEL=gemini-3.1-flash-lite
```

Anahtarı sohbete veya GitHub'a gönderme. Bu alanların doldurulması tek başına uygulamadaki çizim motorunu değiştirmez.

Kaynaklar: [Google Gemini API fiyatlandırması](https://ai.google.dev/gemini-api/docs/pricing), [Generate Content / yapılandırılmış çıktı](https://ai.google.dev/gemini-api/docs/generate-content/structured-output), [Görsel üretimi](https://ai.google.dev/gemini-api/docs/generate-content/image-generation).
