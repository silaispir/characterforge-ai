# Karakter çalışma alanları — v0.12

Proje atölyesi son kaydedilen projeyi otomatik açar; ücretli üretim otomatik başlamaz. Kartlarda mevcut PNG, yoksa etiketli referans görünür. Son üretim hatası yeniden açılışta görünür kalır. API anahtarı girmek görsel isteğini başlatmaz.

**Düzenle ↗** her karakter için ayrı bir `character.html?project=...&character=...` çalışma alanı açar. Sol menü kadroyu, orta alan çizimi/animasyonu, sağ taraf kimlik, animasyon ve AI düzenleme araçlarını içerir.

- Karakter adı, rolü, betimlemesi ve klip tarifi düzenlenir.
- Oynat/duraklat, kare seçme, döngü ve klip başına 1–24 FPS desteklenir.
- Sekiz karenin sırası ve X/Y hizalaması düzenlenebilir. Önceki kare soluk gösterilebilir. Konum değişiklikleri PNG karelerine uygulanır; çerçeve dışına taşan pikseller kesilir.
- PNG ve 4 × 2 sprite sheet yüklenebilir. İçe aktarım görselleri AI çıktısı olarak etiketlenmez.
- Bir karakter veya seçilen tek klip, kullanıcının kendi Gemini anahtarı ve bir görsel isteği onayıyla üretilebilir. Anahtar varsayılan olarak sekme oturumunda saklanır. “Bu cihazda hatırla” ile aynı tarayıcıdaki karakter pencerelerinde de kullanılabilir; projeye veya ZIP'e aktarılmaz.
- Kimlik çizimi değiştiğinde eski görüntü ve klipler sürüm geçmişinde kalır. Eski klipler yeni kimlik için kullanıma sokulmaz. Önceki sürüm geri yüklenebilir.
- Karakter PNG'si, sheet, seçili kare ve yalnızca bu karakteri içeren Unity paketi indirilir. FPS ayarı karelere ve Unity AnimationClip zamanlamasına yansır.

Pencereler BroadcastChannel ile kayıt değişikliklerini bildirir. IndexedDB kayıtlarında atomik sürüm denetimi eski pencerenin yeni veriyi ezmesini önler. Web Locks aynı projede iki eşzamanlı üretim/düzenleme işinin başlamasını engeller. Üretim sırasında başka pencere kayıt başlatırsa işlem ücretli çağrıdan önce reddedilir.

## Doğrulama

Saf mantık testleri referans/AI/içe aktarım ayrımını, kare sırasını, döngü ve tek seferlik güç oynatımını, FPS sınırlarını, karakterler arası veri korunmasını ve başarılı tekrar sonrası hata durumunu kapsar.

Gerçek Chrome'da, açıkça TEST ONLY olarak etiketlenmiş iki karakterli eski test projesiyle çalışma alanı açıldı; 12 FPS kaydedildi; ilk kare X yönünde 4 piksel kaydırıldı; Unity ZIP indirildi. ZIP CRC kontrolü geçti; yalnızca bir karakter, iki klip ve 16 kare vardı; yürüyüş 12 FPS, güç 8 FPS olarak çıktı. Test sağlayıcısıyla yeni kimlik sürümü üretildi, eski kliplerin ayrılması ve sürümden geri gelmesi doğrulandı. Bunlar çizim kalitesi testi değildir.

Gerçek kullanıcı anahtarıyla canlı görsel üretimi yeniden denendi; Google yine HTTP 429 döndürdü. Yeni AI çizimi/animasyonu üretilemedi. Referanslar bu başarısız isteğin çıktısı gibi gösterilmez. Unity Editor kurulu olmadığı için C# derlemesi ve oyun içindeki oynatım ayrıca doğrulanmalıdır.
