# CharacterForge AI

Unity için AI destekli, yerel çalışan 2D karakter atölyesi. Ücretsiz yerel Stable Diffusion üretimi, Türkçe betimleme, mevcut PNG üzerinden düzenleme ve Unity’ye sprite paketi aktarımı.

## Başlat

Node.js **22.15 veya üzeri** gerekir. Harici npm bağımlılığı yoktur; `npm install` gerekmiyor.

```powershell
git clone https://github.com/silaispir/characterforge-ai.git
cd characterforge-ai
npm start
```

Tarayıcıda **http://127.0.0.1:4317** adresini aç.

Windows’ta klasördeki `start.bat` dosyasını da çalıştırabilirsin. Sunucu yalnızca `127.0.0.1` üzerinde dinler; internete yayınlanmış bir uygulama değildir.

## Şu anda çalışanlar

- Türkçe karakter betimleme, Pixel Art / boyama / çizgi tarzı ve kamera açısı seçimi.
- Dört adet kodla çizilmiş demo karakter ve demo paletini değiştirerek deneme. Bu karakterler AI çıktısı olarak gösterilmez.
- Şeffaf PNG referansı ile AI üretimi ve seçili karakter üzerinde görselli düzenleme.
- PNG içe aktarma; gerçek alfa kanalı korunur. Opak kaynak görsellerden otomatik arka plan kaldırılmaz.
- Şeffaf zemin ve basit oyun sahnesi önizlemesi, yakınlaştırma, yatay çevirme.
- IndexedDB ile bu tarayıcıda karakter koleksiyonu. Kaydet düğmesi mevcut kaydı günceller; AI üretimleri ayrı kayıt oluşturur.
- 128 / 256 / 512 / 1024 piksel PNG indirme.
- Unity ZIP paketi: PNG, JSON ayar dosyası, C# Editor importer ve yönergeler.
- PPU ve pivot seçimi. Pixel Art için Point, diğer tarzlar için Bilinear filtreleme.

## Ücretsiz yerel AI üretimini etkinleştir

Python 3.10–3.13, Node.js 22.15+ ve ilk kurulum için internet gerekir. Proje klasöründe:

```powershell
npm run setup:local
npm start
```

Atölyede **Bu bilgisayarda · Ücretsiz** motorunu seç. API anahtarı veya ücretli hesap gerekmez. PyTorch ve model dosyaları birkaç GB indirir; kurulum bağlantıya göre uzun sürebilir. Yaklaşık 15 GB boş alan ayırmak uygundur. Modeller ve izole Python ortamı `.local/` altında tutulur ve GitHub’a gönderilmez. İndirme yarıda kesilirse aynı komutu tekrar çalıştır. Model indirmeleri kaldığı yerden devam eder ve sağlanan LFS SHA256 değerleri kontrol edilir.

Stable Diffusion 1.5 512×512 görsel üretir. Türkçe metin Helsinki-NLP çeviri modeliyle **bilgisayarında** İngilizceye çevrilir. Kurulumdan sonra üretim sırasında modeller çevrimdışı yüklenir; metinler üçüncü taraf servise gönderilmez. Üretim başına API ücreti yoktur; elektrik, RAM ve GPU kullanılır.

GTX 1650 / 1660 kartlarında tam hassasiyet ve katman bazında CPU offload kullanılır. Bu düşük VRAM kullanımını önceler ve yavaş olabilir. Her işten sonra Python süreci kapanarak GPU belleğini serbest bırakır. Varsayılan 24 adım; `.env` içinde `LOCAL_AI_STEPS=8`–`40` ile değiştirilebilir.

Yerel model, karmaşık talimatlara uyum ve karakter tutarlılığı açısından sınırlıdır. Arka plan yerel U2NetP modeliyle ayrılır; saç, kıyafet ve ekipman kenarlarını kontrol et. Yerel Pixel Art modu önce bir karakter illüstrasyonu üretir; bunu 64×64 ızgara, 24 renk ve keskin alfa kenarlarıyla piksele dönüştürür. İçe aktarılan PNG dosyaları bu temizleme işleminden geçirilmez. Renk paleti yaklaşık renk adlarıyla yönlendirilir; kesin renk eşleşmesi garanti edilmez.

Model kartları: [Stable Diffusion 1.5 / CreativeML OpenRAIL-M](https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5), [Helsinki-NLP Türkçe–İngilizce](https://huggingface.co/Helsinki-NLP/opus-mt-tr-en). [U2Net / Apache 2.0](https://github.com/xuebinqin/U-2-Net) arka plan modeli de yerel olarak kullanılır. Kullanım koşulları model kartlarında yer alır.

## İsteğe bağlı ücretli OpenAI bağlantısı

```powershell
Copy-Item .env.example .env
```

`.env` dosyasında `OPENAI_API_KEY` alanına kendi API anahtarını ekle. Ardından sunucuyu yeniden başlat. Varsayılan model `gpt-image-1.5`; model erişimine göre `OPENAI_IMAGE_MODEL` ile değiştirilebilir. Seçilen modelin Images API üzerinde şeffaf PNG üretimi ve düzenlemeyi desteklemesi gerekir.

**API anahtarını GitHub’a veya sohbete gönderme.** `.env` Git tarafından yok sayılır. Anahtar yalnızca Node sunucusunda kullanılır ve tarayıcıya aktarılmaz. Betimleme ve seçilen referans görsel, üretim/düzenleme isteği sırasında OpenAI’a gönderilir. ChatGPT aboneliği API kullanımını kapsamaz; her üretim/düzenleme ücretli olabilir. Otomatik tekrar deneme yapılmaz.

OpenAI anahtarı yalnızca **OpenAI API · Ücretli** motoru için gereklidir. Ücretsiz motor seçildiğinde ücretli API’ye otomatik geçiş yapılmaz. Yerel model henüz kurulmadıysa örnekler, PNG içe aktarma, koleksiyon ve Unity dışa aktarma çalışır.

## Unity’ye aktar

1. Atölyede karakterini seç, çıktı boyutunu, PPU’yu ve pivotu ayarla.
2. **Unity paketini indir** ile ZIP’i indir.
3. ZIP’i aç, içindeki `Assets` klasörünü Unity projenin ana klasörüne kopyala.
4. Unity C# dosyasını derledikten sonra ilk kurulumda **Tools → CharacterForge → Reimport characters** çalıştır.
5. `Assets/CharacterForge/Characters/<karakter>/Character.png` dosyasını sahneye sürükle.
6. İsteğe bağlı: sprite’ı seç, **Tools → CharacterForge → Create prefab from selected sprite** çalıştır.

Paket bir `.unitypackage` değildir; klasör olarak kopyalanır. C# importer yalnızca `Assets/CharacterForge/Characters/` altındaki `Character.png` dosyalarını işler. Aynı karakter adıyla dışa aktarılan paket aynı klasör yolunu kullanır; yeni sürümü ayrı saklamak için karakter adını değiştir. İlk aktarımda script ve sprite derleme sırasından dolayı yeniden içe aktarma gerekir.

**Sınırlar:** Tek kare 2D sprite; animasyon, sprite sheet, rig, 3D model, collider veya hareket kodu içermez. AI ile farklı pozlar arasında kimlik tutarlılığı garanti edilmez. Pixel Art isteği modelin resim üretimini yönlendirir; gerçek bir piksel ızgarası veya sınırlı palet garantisi vermez. C# importer Unity Editor içinde henüz çalıştırılmadı; hedef projede doğrulanmalı. Kaynak görselin kenarlarındaki şeffaf boşluk, görsel pivotuyla karakterin ayak noktası arasında boşluk bırakabilir.

Koleksiyon yalnızca kullanılan tarayıcı ve adres için geçerlidir; tarayıcı verilerini temizlemek kayıtları siler. Önemli tasarımları PNG/ZIP olarak yedekle. Yeni karakter veya örnek seçmeden önce mevcut çalışmanı kaydet.

## Kontroller

```powershell
npm run check
npm test
```

Testler: betimleme doğrulama, PNG boyutu, ZIP CRC/binary bütünlüğü, Unity metadata, HTTP istek işleyicisi, çapraz kaynak istek engeli ve API anahtarı eksikliği. Üretim/düzenleme bağlantısı sahte servis yanıtlarıyla test edilir; gerçek API üretimi test sırasında çağrılmaz. HTTP testleri ağ soketi açmadan gerçek istek işleyicisini çalıştırır.

Sekiz Node testi ve üç Python görsel işleme testi bulunur. Python testlerini `python -m unittest discover -s tests -p test_image_utils.py` ile çalıştırabilirsin (Pillow gerekir). Tarayıcıda atölye açılışı, karakter kaydı, koleksiyon ve PNG/ZIP indirme kontrolleri yapıldı. Tarayıcıdan indirilen ZIP ayrıca Python ile açılarak CRC, PNG alfa kanalı ve Unity ayarları doğrulandı. Gerçek yerel metinden görsel üretimi ve referansla düzenleme GTX 1650 üzerinde çalıştırıldı. Çıktı 512×512 RGBA olarak doğrulandı; şeffaflık içeren AI görseliyle Unity ZIP paketi de kontrol edildi. Model bazen yüz bozuklukları, istenmeyen yazılar veya karaktere bağlı süslemeler üretebilir; taslakları oyuna eklemeden önce incele. Unity Editor bu bilgisayarda bulunamadığı için Editor içindeki test bekliyor.

## Mimari

```text
public/        Vanilla JavaScript, Canvas, CSS, IndexedDB
server/        Node HTTP server, OpenAI Images REST adapter, ZIP exporter
unity/Editor/  Unity asset postprocessor and prefab menu
tests/         Node built-in test runner
```

Çalışma zamanı bağımlılığı olmaması, projeyi hızlıca açmayı ve geliştirmeyi kolaylaştırır. Sunucu yerel kullanım içindir; çok kullanıcılı yayın öncesi kimlik doğrulama, kullanıcı başına kota, kalıcı iş kuyruğu ve güvenli dosya deposu eklenmelidir.

## Sonraki aşamalar

- Gerçek API anahtarıyla üretim/düzenleme kalitesi ve şeffaflık denemeleri.
- Unity projesi içinde importer ve prefab doğrulaması.
- Referans karakterin kontrollü poz varyasyonları ve kare tutarlılığı değerlendirmesi.
- Sprite sheet düzenleyici ve Unity animasyon aktarımı.
- Ayrı bir üretim hattı olarak 3D model, rig ve animasyon.

API referansları: [OpenAI Images](https://developers.openai.com/api/reference/resources/images), [Unity TextureImporterSettings](https://docs.unity3d.com/ScriptReference/TextureImporterSettings.html).
