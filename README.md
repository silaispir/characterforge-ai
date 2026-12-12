# CharacterForge AI

Oyun hikâyesi veya referanstan karakter kadrosu, PNG ve animasyon varlıkları hazırlayan Unity odaklı bir üretim stüdyosu. Ücretsiz yerel Stable Diffusion üretimi, Türkçe betimleme, mevcut PNG üzerinden düzenleme ve Unity’ye sprite paketi aktarımı.

**v0.18:** Her güç türünün kendi koreografisi var: elini kaldırıp fırlatma, ok çekme, iki elle ışın itme, kalkan kaldırma, zıplayıp yere vurma, küreyi başın üstünde büyütüp atma ve güç toplama. Hazırlık efektleri de türe göre ayrılır. Ayrı kol katmanı olan karakterlerde kollar tam kalkar; tek parça görselde ağ katlanmasın diye hareket gövdeyle taşınır. Atölyede "Gemini ile gerçek büyü pozlarını çiz" seçeneği, tek ücretli görsel isteğiyle aynı karakterin 8 gerçek pozunu çizer. Efekt, kareler arası farktan bulunan hareketli eli izler: hazırlıkta kalkan elde toplanır, salımda fırlatılır.

**v0.19:** Tek parça görselde de kol gerçekten kalkar: kollar ayrı bir doku katmanına ayrılır, kolun açtığı boşluk gövde renkleriyle doldurulur ve kol katman olarak gövdenin üzerinde döner. Yeni "3D modele dönüştür" paneli, önizlemedeki karakteri kendi Tripo anahtarınla dokulu bir GLB modele çevirir. Ardından Mixamo uyumlu iskelet ekler ve en fazla 5 hazır animasyon (bekleme, yürüme, koşu, zıplama, kılıç savurma ve diğerleri) uygular. Yaklaşık ücretler: model $0.40, iskelet $0.25, animasyon başına $0.10. Her adım ayrı onay ister, otomatik tekrarlanmaz. Durum sorgusu ve bakiye kontrolü ücretsizdir. Görev kimlikleri tarayıcıda saklanır; anahtar saklanmaz.

**v0.20:** Güç hareketini artık projenin yapay zekâsı tasarlıyor. "Gemini ile efekti tasarla" düğmesi efektle birlikte büyü hareketinin anahtar karelerini de üretir: omuz ve dirsek açıları, gövde eğimi ve çömelme. Bu, Gemini’nin ücretsiz katmanda da çalışan metin modeliyle yapılır. Kol artık sopa gibi dümdüz kalkmaz: dirsekten bükülür, fırlatmadan önce başın arkasına kurulur (bu sırada kol gövdenin arkasında çizilir), bırakışta düzleşir ve ileri uzanır. Enerji, kurulma sırasında başın üstünde toplanır.

**v0.21:** Hazır güçler de Gemini hareketiyle oynar. Luna, Sera, Aras ve Veyra’nın hareketleri her gücün tarifinden Gemini ile tasarlandı ve projeye sabit olarak eklendi; anahtar gerekmez. Luna kolunu başının arkasına kurup fırlatır, Sera yayı omuz hizasında tutup oku çeker, Aras önkolunu kaldırıp kalkanı ileri iter, Veyra iki kolunu başının üstüne kaldırıp küreyi büyütür. Hareket açıları artık resmin kendi kol duruşuna göre düzeltilir: 90° gerçekten yana, 180° gerçekten yukarıdır. Başın üstüne kalkan kollar başın arkasında çizilir, yüzü kapatmaz.

**v0.22:** Güç ve zıplama animasyonunda çömelirken bacaklar artık bozulmaz. Önceden diz resmin düzleminde yana itildiği için bacaklar O şeklinde açılıyor, çizmeler içe yatıyordu. Önden bakışta diz kameraya doğru gittiği için artık bacak sadece kısalır, çok hafif dışa kavislenir. Gemini’nin tasarladığı derin çömelme ve parmak ucunda yükselme hareketleriyle denendi.

**v0.23:** Karakter çizimi artık Google’ın en yeni görsel modeli **Nano Banana 3** (`gemini-nano-banana-3`) ile yapılır; anahtar görmüyorsa Nano Banana Pro, 2.1 ve 2’ye düşer. Güç hareketi ve proje planı en güçlü metin modeli **Gemini 4 Carbon** (`gemini-4-carbon`) ile tasarlanır. Carbon ve Nano Banana 3 faturalaması açık bir Google projesi ister: Gemini/Google AI Plus aboneliği API’yi kapsamaz. Anahtar ücretsiz katmandaysa güç hareketi otomatik olarak ücretsiz `gemini-3.1-flash-lite` ile tasarlanır; görsel üretimi “14 saat bekle” yerine “faturalamayı aç, ücret alınmadı” der.

**v0.24:** Hazır karakterlerin güç animasyonları baştan tasarlandı. Güçler saldırı değil, yardımcı büyü olduğu halde hepsi fırlatma/ok gibi oynuyordu. Gemini’ye artık karakterin kendisi ve gücünün anlamı veriliyor: Luna kollarını kaldırıp kayıp yolları aydınlatan bir ışık yükseltir (Anı Damlası), Sera eğilip elini uzatarak yeşil bir iz çizer (Yankı İzi), Aras elini kurar gibi kaldırıp dönen bir saat mandalı açar (Zaman Mandalı), Veyra kollarını açıp çevresini geçmişe döndüren bir halka yayar (Tutulma). Hareketlere öne/geri adım (`step`) eklendi: kurulurken geri, bırakışta öne ağırlık aktarılır. Gemini tarifi güce göre hareket seçer, gerçekten bir şey fırlatılmıyorsa fırlatma kullanmaz; bırakış sonrası küçük taşma ve yerine oturma karesi ister.

**v0.25:** Güçler artık karşıdaki düşmana vurur. Efekt motoruna `buildup: "aura"` eklendi: kurulma sırasında karakterin çevresinde yerden enerji yükselir, bırakışta asıl saldırı çıkar. Luna ışığı toplayıp başının üstünde büyüttüğü anı küresini düşmana fırlatır, küre çarpınca patlar. Aras iki yumruğunu kaldırıp yere vurur, yerde altın bir zaman şok dalgası yayılır. Veyra kollarını kaldırıp halkalı tutulma küresini büyütür ve karşıya gönderir. Sera’nın yeşil iz ışını aynı kaldı. Gemini tarifi her gücün bırakışta öndeki düşmana çarpmasını ister; auranın tek başına güç olarak değil, hazırlık olarak kullanılmasını söyler.

**v0.26:** Yeni **Yıldırım** efekt türü: elde çatırdayan kıvılcımlar toplanır, bırakışta elden düşmana keskin zikzaklı, dallanan bir şimşek çakar ve her karede şekli değişerek titrer; çarptığı yerde kıvılcım patlaması olur. Gemini yıldırım, gök gürültüsü ve elektrik güçlerinde bu türü seçer. Animasyonlar artık **24 veya 30 kare** ve **24/30 FPS** olabilir; yeni varsayılan 24 kare · 24 FPS (1 saniyelik klip, eskisinin iki katı akıcı). Sprite sheet en fazla 4096 px genişlikte kalır; 512 px karelerde 24/30 kare için yüksekliği 6144/8192 px’e çıkar.

**v0.17:** Güç animasyonları yeniden yazıldı. Yeni katmanlı VFX motoru (public/vfx.js) yedi efekt türü çizer: mermi, enerji oku, ışın, kalkan, patlama dalgası, yörüngeli küre ve aura. Efekt; enerji toplama, salım parlaması, şok dalgası, isabet ve sönümlenme evrelerinden geçer, karaktere renkli ışık vurur. Gemini her güç için efekt tasarımı (tür, parçacık, üç renk, yoğunluk) üretir: proje planında ek ücret olmadan, atölyede ise "Gemini ile efekti tasarla" ile tek metin isteğiyle. Proje modunda Gemini büyü pozlarını efektsiz çizer; efekt, eli veya silah ucunu bulan bir katman olarak eklenir. Böylece beyaz arka plan temizliği efekti bozmaz. Unity paketinde güç kareleri efektli gelir, ayrıca VFX/ klasöründe şeffaf efekt katmanı bulunur.

**v0.16:** Animasyon önizlemesinin donması düzeltildi (negatif kare indeksi döngüyü durduruyordu). Gemini model adı artık anahtarın erişebildiği modellerden otomatik seçilir (varsayılan `gemini-3.1-flash-image`; eski `gemini-nano-banana-2.1` adı Google'da yoktu). Plan isteği `responseMimeType` + `responseJsonSchema` kullanır. Görsel işleme `.local/venv` yoksa Pillow kurulu sistem Python'unu kullanır (`CF_PYTHON` ile seçilebilir). Sprite sheet'ler boşluklardan kesilir, kareler ortak ayak çizgisine ve ölçeğe hizalanır. Proje atölyesinde **Görseli dönüştür** modu (fotoğraf/eskiz → hikâyeye uygun oyun karakteri) ve **3D görünümlü render** tarzı eklendi.

**v0.13:** Hazır animasyonları otomatik oynatma, mevcut PNG üzerinden doğrudan AI hareket üretimi, tek karakterlik eksik klip üretimi, güvenli Gemini bağlantı/kota tanısı ve indirilebilir test raporu. [Animasyon hattı ve doğrulama sınırları](ANIMATION-PIPELINE.md).

**v0.12:** Karakter başına ayrı çalışma alanı, PNG/sheet içe aktarımı, kare hizalama ve sıralama, klip başına FPS, sürüm geçmişi, tek karakter/klip AI düzenleme ve Unity aktarımı. [Çalışma alanları](WORKSPACES.md).

**v0.11:** Vercel yayın desteği, sunucuda Sharp ile PNG/şeffaflık ve 8 kare ayırma, büyük görsel yanıtlarını akışla iletme, tarayıcıda Unity ZIP hazırlama, Luna–Aras örnek senaryosu. [Yayın notları](VERCEL.md).

**v0.10:** [Oyun projesi oluştur](http://127.0.0.1:4317/project.html): hikâye/referans → AI kadro ve hareket planı → karakter çizimleri → her klip için 8 gerçek AI pozu → tek Unity ZIP’i. Gemini çizimi her kullanıcının kendi API anahtarıyla yapılır. Ücretsiz yerel atölye korunur. [Proje akışı](PROJECT.md) · [Gemini bağlantısı](GEMINI.md).

**v0.8:** Betimlemeden üç yön adayı, görünür parça katmanları, tahmini iskelet ve katmanlı Unity seti üretim akışı. **Gerçek SD 1.5 testleri profesyonel çizim/yön tutarlılığı kabulünü geçmedi.** [Gerçek üretim test sonuçları](GENERATION-ACCEPTANCE.md).

**v0.7:** Pelvis deformasyonu koruması, genişliği sabit bacak projeksiyonu, dört güç profili ve hedef üzerinde güç testi. Idle / Walk / Jump / Cast, klip başına 16 kare ve 512 piksel çıktı desteklenir. [Animasyon ayrıntıları](ANIMATION.md).

**v0.6:** Ay Kırığı örnek evreni, dört hazır karakter, WASD ile hareket ve anı toplama testi, serbest adım döngüsü. [Hikâye ve karakterler](STORY.md).

**v0.5:** Ayrıntılı hazır Luna konsepti, kesintisiz ağ animasyonu, ayak hedefleme, gerçek sprite sheet içe aktarma ve 512 piksel animasyon çıktısı. Yeni kurulum DreamShaper 8 profilini kullanır. [Animasyon, kalite ve mevcut sınırlar](ANIMATION.md).

## Başlat

Node.js **22.15 veya üzeri** gerekir. Yerel atölye Node.js ile çalışır. Vercel görsel işleme bileşeni için `npm install` komutuyla Sharp kurulur.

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
- PPU, merkez / alt kenar / görselin tabanı pivotu ve şeffaf kenar boşluğu kırpma seçimi. Pixel Art için Point, diğer tarzlar için Bilinear filtreleme.
- Yerel üretimde tasarım kodu (seed), 16 / 24 / 32 adım ve referans düzenleme miktarı kontrolü. Kullanılan ayarlar koleksiyonda ve Unity metadata dosyasında saklanır.

## Ücretsiz yerel AI üretimini etkinleştir

Python 3.10–3.13, Node.js 22.15+ ve ilk kurulum için internet gerekir. Proje klasöründe:

```powershell
npm run setup:local
npm start
```

Atölyede **Bu bilgisayarda · Ücretsiz** motorunu seç. API anahtarı veya ücretli hesap gerekmez. PyTorch ve model dosyaları birkaç GB indirir; kurulum bağlantıya göre uzun sürebilir. Yaklaşık 15 GB boş alan ayırmak uygundur. Modeller ve izole Python ortamı `.local/` altında tutulur ve GitHub’a gönderilmez. İndirme yarıda kesilirse aynı komutu tekrar çalıştır. Model indirmeleri kaldığı yerden devam eder ve sağlanan LFS SHA256 değerleri kontrol edilir.

Yeni kurulum DreamShaper 8 ile 512×512 görsel üretir. Eski kurulumlarda temel Stable Diffusion 1.5, yükseltme tamamlanana kadar kullanılabilir. Türkçe metin Helsinki-NLP çeviri modeliyle **bilgisayarında** İngilizceye çevrilir. Kurulumdan sonra üretim sırasında modeller çevrimdışı yüklenir; metinler üçüncü taraf servise gönderilmez. Üretim başına API ücreti yoktur; elektrik, RAM ve GPU kullanılır. Bu oturumda yeni model indirmesi ağ engeline takıldı; bu bilgisayarda DreamShaper çıktısı henüz doğrulanmadı. Hazır Luna konsepti sohbet içinde oluşturulmuştur; yerel motorun çıktısı değildir.

GTX 1650 / 1660 kartlarında tam hassasiyet ve katman bazında CPU offload kullanılır. Bu düşük VRAM kullanımını önceler ve yavaş olabilir. Her işten sonra Python süreci kapanarak GPU belleğini serbest bırakır. Varsayılan 24 adım; arayüzden 16 / 24 / 32 seçilebilir. Arayüzden adım gönderilmeyen API çağrılarında `.env` içindeki `LOCAL_AI_STEPS=8`–`40` kullanılır.

**Üretim kontrolü** bölümünde tasarım kodunu boş bırakırsan rastgele kod seçilir. **Son kod** ile son görselin kodunu sonraki üretime kopyalayabilirsin. Aynı betimleme, kod, model ve ayarlar benzer sonuç üretmeyi kolaylaştırır; farklı donanım ve sürümlerde birebir eşleşme garantisi yoktur. Düzenleme miktarı yükseldikçe referanstan daha fazla uzaklaşabilir. Uzun betimlemelerde değişiklik isteği ve görsel ayrıntılar önceliklendirilir; modelin metin sınırına sığmayan içerik kısaltılır ve arayüzde belirtilir.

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

1. Atölyede karakterini seç, çıktı boyutunu, PPU’yu, çerçeveyi ve pivotu ayarla. **Boşlukları kırp** karakteri kare çıktı içinde küçük bir payla büyütür; **Görselin tabanı** pivotu görünür alfa sınırının alt orta noktasını kullanır. Bu geometrik nokta, eğik veya havada duran karakterlerde anatomik ayak noktasına karşılık gelmeyebilir.
2. **Unity paketini indir** ile ZIP’i indir.
3. ZIP’i aç, içindeki `Assets` klasörünü Unity projenin ana klasörüne kopyala.
4. Unity C# dosyasını derledikten sonra ilk kurulumda **Tools → CharacterForge → Reimport characters** çalıştır.
5. `Assets/CharacterForge/Characters/<karakter>/Character.png` dosyasını sahneye sürükle.
6. İsteğe bağlı: sprite’ı seç, **Tools → CharacterForge → Create prefab from selected sprite** çalıştır.

Paket bir `.unitypackage` değildir; klasör olarak kopyalanır. C# importer yalnızca `Assets/CharacterForge/Characters/` altındaki `Character.png` dosyalarını işler. Aynı karakter adıyla dışa aktarılan paket aynı klasör yolunu kullanır; yeni sürümü ayrı saklamak için karakter adını değiştir. İlk aktarımda script ve sprite derleme sırasından dolayı yeniden içe aktarma gerekir.

**Sınırlar:** Sağdaki tek kare paketi animasyon içermez; animasyon paketi ayrı editörden indirilir. Hareket, kesintisiz ağ deformasyonu veya içe aktarılan karelerle oluşturulur; AI ile yeni poz çizimi yapılmaz. 3D model, Unity kemik rig varlığı, collider veya oyun hareket kodu üretilmez. Yerel Pixel Art çıktısı 64×64 ızgaraya ve 24 renge dönüştürülür; bu, elle hazırlanmış piksel çizim kalitesini garanti etmez. C# araçları Unity Editor içinde henüz çalıştırılmadı; hedef projede doğrulanmalı. Alt kenar pivotunda kaynak görselin şeffaf boşlukları konumu etkiler; görselin tabanı seçeneği alfa sınırına göre hizalar. Kırpma ve yatay çevirme kaynak pikselleri değiştirmeden kaydedilir; koleksiyondan açınca geri alınabilir.

Koleksiyon yalnızca kullanılan tarayıcı ve adres için geçerlidir; tarayıcı verilerini temizlemek kayıtları siler. Önemli tasarımları PNG/ZIP olarak yedekle. Yeni karakter veya örnek seçmeden önce mevcut çalışmanı kaydet.

## Kontroller

```powershell
npm run check
npm test
```

Testler: betimleme doğrulama, PNG boyutu, ZIP CRC/binary bütünlüğü, Unity metadata, HTTP istek işleyicisi, çapraz kaynak istek engeli ve API anahtarı eksikliği. Üretim/düzenleme bağlantısı sahte servis yanıtlarıyla test edilir; gerçek API üretimi test sırasında çağrılmaz. HTTP testleri ağ soketi açmadan gerçek istek işleyicisini çalıştırır.

Kırk sekiz Node testi ve on iki Python testi bulunur. Python testlerini `python -m unittest discover -s tests -p "test_*.py"` ile çalıştırabilirsin (Pillow gerekir). Bunlar alfa sınırı ve ayna/kırpma geometrisini, tasarım kodu ve üretim sınırlarını, metin bütçesini ve ücretli servise otomatik geçilmediğini de kontrol eder. Tarayıcıda atölye açılışı, karakter kaydı, koleksiyon ve PNG/ZIP indirme kontrolleri yapıldı. Tarayıcıdan indirilen ZIP ayrıca Python ile açılarak CRC, PNG alfa kanalı ve Unity ayarları doğrulandı. Gerçek yerel metinden görsel üretimi ve referansla düzenleme GTX 1650 üzerinde çalıştırıldı. Çıktı 512×512 RGBA olarak doğrulandı; şeffaflık içeren AI görseliyle Unity ZIP paketi de kontrol edildi. Model bazen yüz bozuklukları, istenmeyen yazılar veya karaktere bağlı süslemeler üretebilir; taslakları oyuna eklemeden önce incele. Unity Editor bu bilgisayarda bulunamadığı için Editor içindeki test bekliyor.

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
- AI ile yeni poz üretimi, elle kare düzenleme ve çok yönlü animasyon.
- Ayrı bir üretim hattı olarak 3D model, rig ve animasyon.

API referansları: [OpenAI Images](https://developers.openai.com/api/reference/resources/images), [Unity TextureImporterSettings](https://docs.unity3d.com/ScriptReference/TextureImporterSettings.html).

## Gerçek karakter seti üretimi ve kabul testi

Ücretsiz yerel motorda **Karakter seti üret** açıkken tek düğme önce ön görünümü, sonra bu çizim koşuluyla yan/arka adayları üretir. Üretim başına üç çıkarım yapılır. Sonuçtaki ayrı katmanlar tahmini insan oranlarıyla hazırlanır; öğrenilmiş anatomik segmentasyon veya gizli yüzey üretimi değildir. Atölye görünüm seçimi, katmanlı önizleme ve ayrı Unity iskelet paketi sunar. Kesilmiş veya uzuvları ayrılamayan adaylarda animasyon oynatma/dışa aktarma engellenir; kaynak adaylar inceleme için indirilebilir.

Katmanlı set ZIP içindeki Assets klasörünü Unity projesine kopyala; **Build layered rigs** ile her yön için düzenlenebilir hiyerarşi/prefab ve dört temel klip oluştur. **Validate layered rigs** yapısal kontrol menüsüdür; bu bilgisayarda Unity Editor bulunmadığından henüz çalıştırılmadı. Web güç efektleri bu prefabın parçası değildir; efektli PNG klipleri ayrı animasyon paketindedir.

Sunucu çalışırken gerçek model testini yeniden yürütmek için `python scripts/acceptance-local.py --case all --steps 16` çalıştır. Bu uzun süren bir GPU testidir; unit testlerde otomatik başlatılmaz. Her istek, seed, süre, PNG ve rapor yerel kabul testi klasörüne yazılır. Rapor dosyasının oluşması görsel kabul anlamına gelmez. [Gözlenen başarısızlıklar ve test kapsamı](GENERATION-ACCEPTANCE.md).

## Yeni proje üretim hattı

Sunucuyu başlattıktan sonra `/project.html` aç. Gemini için diffusion modeli yerine yalnızca `npm run setup:images` ile hafif görsel işleme kurulumu yeterlidir. API anahtarını atölyede veya proje sayfasındaki parola alanına gir; sayfa yenilemelerinde korunur. “Bu cihazda hatırla” seçilirse tarayıcı kapandıktan sonra da saklanır. Proje sayfası AI üretim planını ve toplam görsel sayısını gösterir; açık onay olmadan çizime başlamaz. [Kullanım, kapsam ve doğrulama durumu](PROJECT.md).
