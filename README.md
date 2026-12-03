# CharacterForge AI

Unity için AI destekli, yerel çalışan 2D karakter atölyesi. Türkçe betimlemeden karakter üretimi, mevcut PNG üzerinden düzenleme ve Unity’ye sprite paketi aktarımı için ilk sürüm.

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

## Gerçek AI üretimini etkinleştir

```powershell
Copy-Item .env.example .env
```

`.env` dosyasında `OPENAI_API_KEY` alanına kendi API anahtarını ekle. Ardından sunucuyu yeniden başlat. Varsayılan model `gpt-image-1.5`; model erişimine göre `OPENAI_IMAGE_MODEL` ile değiştirilebilir. Seçilen modelin Images API üzerinde şeffaf PNG üretimi ve düzenlemeyi desteklemesi gerekir.

**API anahtarını GitHub’a veya sohbete gönderme.** `.env` Git tarafından yok sayılır. Anahtar yalnızca Node sunucusunda kullanılır ve tarayıcıya aktarılmaz. Betimleme ve seçilen referans görsel, üretim/düzenleme isteği sırasında OpenAI’a gönderilir. ChatGPT aboneliği API kullanımını kapsamaz; her üretim/düzenleme ücretli olabilir. Otomatik tekrar deneme yapılmaz.

Anahtar olmadan örnekler, PNG içe aktarma, koleksiyon ve Unity dışa aktarma çalışır. Üretim düğmesi bağlantı kurulumunu gösterir; sahte AI sonucu üretmez.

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

İlk geliştirme oturumunda 7 test ve JavaScript sözdizimi kontrolleri geçti. Oturumun ağ yalıtımı nedeniyle tarayıcı yerel sunucuya bağlanamadı; görsel ve etkileşim kontrolleri henüz tamamlanmadı. Gerçek AI üretimi ve Unity Editor testi de bekliyor.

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
