# Oyun projesi üretimi

Yeni giriş noktası: **http://127.0.0.1:4317/project.html**. Ana sayfada **Oyun projesi oluştur** bağlantısı da bulunur.

## Kullanım

1. Oyunun dünyasını, hikâyesini ve istediğin karakterleri anlat. İstersen ilk karakter için PNG/JPEG/WebP referansı ekle.
2. Karakter sayısı, görsel dil, kamera, istenen hareketler ve güçleri belirt. Şu an proje başına 1–6 karakter; karakter başına en fazla 8 klip ve 4 güç desteklenir.
3. Kendi Gemini API anahtarını gir ve bir metin isteğiyle üretim planını hazırla. AI isimleri, rolleri, betimlemeleri, renk paletlerini, hareket tariflerini ve her güce bağlı animasyonu planlar.
4. Kadroyu ve toplam görsel isteğini incele. Her karakter kimliği için 1, her hareket için 1 sprite-sheet isteği yapılır. Örneğin 2 karakter ve toplam 8 klip, 10 görsel isteğidir. Metin planlama isteği ayrıdır.
5. Görsel üretimini onayla. Karakter kimlikleri ve klipler sırayla üretilir. Her animasyon, ilgili karakterin kendi üretilmiş PNG'sini referans alır. İlk karakterin kimlik çizimi yüklenen referansı da kullanabilir.
6. İstersen mevcut yanıt bittikten sonra durdur. Tamamlanan varlıklar kaydedilir. Sayfa yenilenince anahtar silinir; projeyi açıp anahtarını tekrar girerek eksiklerden devam edebilirsin. Tamamlanmış varlık yeniden istenmez. Başarısız veya yanıtı kaybolmuş istekler daha önce ücretlenmiş olabilir; devam için ayrıca onay gerekir.
7. Çizimleri ve klipleri hareketli önizlemede incele. Tek PNG veya sheet indirebilir, tüm varlıklar tamamlanınca görsel inceleme onayıyla tek Unity paketi alabilirsin.

Üretim başladıktan sonra proje ayarları kilitlenir; yeni tasarım için **Yeni proje** kullanılır. Üretim başlamadan hikâye/hareketleri değiştirirsen planı yeniden hazırlamak gerekir. Çözünürlük değişikliği için yeniden metin planı gerekmez.

## Animasyon nasıl oluşur?

Gemini'ye karakter referansı ve klibin hareket tarifi gönderilir. Modelden 4 sütun × 2 satırda sekiz ardışık poz istenir. Güç kliplerinde hazırlık, salım, efekt ve toparlanma istenir. Bu akışta animasyon, duran bir PNG'nin bacaklarını esneterek üretilmez; pozları görsel model çizer.

Kareler eşit ızgaradan ayrılır ve beyaz fon yerelde temizlenir. 2K kare sheet'te her hücre 512×1024, 1K'da 256×512 piksel olur. Model farklı boyutta yanıt verirse gerçek hücre boyutu metadata'dan takip edilir. Kaynak pozu yeniden çizme veya eksik uzuvları düzeltme postprocess tarafından yapılmaz.

Modelin ızgarayı, kimliği, anatomiyi ve poz geçişlerini doğru üretmesi garanti edilmez. Teknik kontroller bozuk ızgarayı, boş kareyi veya çerçeve temasını bulabilir; bunlar sanat ve hareket incelemesinin yerine geçmez. Gerçek Gemini çıktısı bu geliştirme oturumunda henüz alınamadı; [doğrulama durumu](PROJECT-ACCEPTANCE.md).

## Unity paketi

ZIP; her karakter için kimlik PNG'si, sheet'ler, ayrı kare PNG'leri, karakter/güç/klip metadata'sı, proje özeti ve `CharacterForgeProject.cs` içerir. Assets klasörünü Unity projesine kopyala; derleme sonrası **Tools → CharacterForge → Build project characters** çalıştır. Her karakter için klipler, Animator Controller ve prefab oluşur. Tetikleyiciler metadata'da `Play_<clip_id>` olarak listelenir. Örneğin:

```csharp
animator.SetTrigger("Play_walk");
animator.SetTrigger("Play_memory_burst");
```

Bu paket görsel oyun varlıkları üretir. Fizik, yapay zekâ, hasar, cooldown ve oynanabilir bölüm kodu üretilmez. Güç efektleri karelere işlenmiştir. C# araçları Unity Editor içinde henüz çalıştırılmadı.

## Kurulum ve kullanıcıya ait ödeme

```powershell
npm run setup:images
npm start
```

Node 22.15+, Python ve Pillow gerekir. Bu mod için SD model dosyaları veya GPU gerekmez. API ücreti anahtarın bağlı olduğu kullanıcı Google projesine aittir. Uygulama sahibinin Gemini anahtarı kullanılmaz. Ücretsiz yerel atölye ayrı olarak çalışır. [Gemini ayrıntıları](GEMINI.md).

Projeler ve kaynak referanslar bu tarayıcının IndexedDB kaydında saklanır; API anahtarı saklanmaz. Tarayıcı verileri silinirse projeler kaybolur. Sunucu şu an yalnızca localhost'a açıktır. İnternette çok kullanıcılı hizmet olarak yayınlama, hesap sistemi ve barındırma bu sürümün parçası değildir.
