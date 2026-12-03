# Animasyon — v0.8

## Yürüyüş ve şekil koruma

Kaynak görsel 24×40 hücreli, ortak köşelerden oluşan bir WebGL doku ağına bağlanır. Pelvisin merkezi yalnızca gövdeyi izler; kolların ve bacakların etkileri bu bölgeye taşınmaz. Kol ağırlıkları ele doğru daralır. Bacakların perspektif kısalması yatay genişliği değiştirmez. Böylece kol sallanırken kalça/etek şişmesi ve bacakların yana doğru kalınlaşması önlenir.

Yürüyüşte iki ayak yarım döngü arayla temas, geriye taşıma ve havada öne getirme fazlarını izler. Temas yaklaşık %60, taşıma %40 sürer. Küçük gövde ağırlık aktarımı ve kol salınımı eşlik eder. Önden görünümde diz hareketi perspektif kısalmasıyla temsil edilir. Bu yöntem tek çizimden yeni yan yüzler, parmaklar veya uzuv örtüşmelerini çizmez.

**Karaktere hayat ver** panelinde Idle / Walk / Jump / Cast seç. Kare kaydırıcısı, oynatma, ağ kılavuzu, hareket miktarı, adım büyüklüğü ve eklem ayarları kullanılabilir. Hazır konseptler 16 kare, 16 FPS, 512 piksel, %65 hareket ve %90 adımla açılır. Ayarlar karakterle kaydedilir.

## Güç kullanımı

Cast tek oynatımlı hazırlık, salım ve toparlanma klibidir. Doku katlanmasını sınırlamak için tek görsel modunda el ve dirsek hareketi küçüktür. El konumlarını izleyen dört Canvas efekti bulunur:

| Karakter | Güç | Efekt |
| --- | --- | --- |
| Luna | Anı Damlası | Işıklı küre ve iz |
| Sera | Yankı Oku | Yeşil ok ve yaprak parçacıkları |
| Aras | Zaman Kalkanı | Dönen saat halkası |
| Veyra | Tutulma | Koyu çekirdek ve yörünge |

Güç türü, renk ve görünürlük ayarlanabilir. Açık olan efekt Cast PNG karelerine işlenir; ayrı bir Unity parçacık varlığı değildir. Yatay çevirme efekt yönünü de çevirir. İçe aktarılan karelerde el konumu bilinmediğinden yaklaşık yerleşim kullanılır; hazır efekti kapatmak mümkündür.

**Evren ve deneme** bölümünde WASD/yön tuşları hareket, Space veya güç düğmesi güç kullanımı içindir. Eğitim hedefi salım anında menzil içindeyse can kaybeder. Tek klipte bir isabet uygulanır; yeniden kullanım süresi ve hareket kilidi bulunur. Bu alan tam bir savaş sistemi değildir.

## Gerçek kareleri içe aktarma

PNG en fazla 8 MB ve 4096×4096 olabilir. Kareler eşit boyutlu ve boşluksuz ızgarada olmalı; görsel boyutu sütun/satır sayısına tam bölünmelidir. Sütun, toplam satır, **klip başına kare** ve dört klibin **başlangıç satırlarını** ayrı seç. Kareler soldan sağa, satır bitince alttaki satırdan devam eder. Aynı kaynak satır farklı kliplere atanabilir. Orijinal pozlar deforme edilmez; çıktı karesine oranı korunarak sığdırılır. Aralıklı atlas ve değişken boyutlu hücreler desteklenmez. Kaynak ve eşleştirmeler karakterle kaydedilir.

## Unity çıktısı

128 / 256 / 512 piksel ve klip başına 4 / 6 / 8 / 12 / 16 kare desteklenir. 512 pikselde atlas en fazla sekiz sütuna sarılır: 16 kare ve dört klip **4096×4096**, klip başına iki satır oluşturur. `animation-set.json` içindeki `sheetColumns` ve `rowsPerClip` yerleşimi açıklar. Sıra idle / walk / jump / cast'tır. Idle ve walk döngülüdür; jump ve cast tek oynatımlıdır. Tüm karelerin zamanlaması seçilen FPS'yi kullanır.

**Animasyonlu Unity paketini indir** dört klibin ayrı PNG karelerini, atlası, JSON metadata ve C# Editor oluşturucuyu içerir. ZIP'teki Assets klasörünü projenin içine kopyala; derleme bitince **Tools → CharacterForge → Build animation prefabs** çalıştır. Oluşan Animated.prefab sahneye eklenebilir. Ayrı PNG kareleri kullanıldığı için atlas dilimleme gerekmez. Eski üç klipli paketler de desteklenir.

```csharp
animator.SetFloat("Speed", Mathf.Abs(horizontalInput));
animator.SetTrigger("Jump"); // Zıplama başladığında bir kez.
animator.SetTrigger("Cast"); // Güç kullanımı başladığında bir kez.
```

Animasyon pivotu `(0.5, 0.16)`; PPU sağdaki Unity ayarından alınır. Statik PNG kırpma/pivot ayarları bu pakete uygulanmaz. Fizik, collider, Unity kemik varlığı ve oyuncu denetleyicisi üretilmez. Zıplama yüksekliği ve açık güç efektleri karelere işlenmiştir.

## Kalite ve doğrulama

Luna, Sera, Aras ve Veyra sohbet içinde hazırlanmış hazır AI konseptleridir; yerel model çıktısı olarak sunulmazlar. Yerel modelin aynı kaliteyi sağlayacağı doğrulanmadı. Yerel model yön adayları çizebilir; ancak kontrollü yeni hareket pozları ve doğrulanmış çok yönlü sprite seti henüz yoktur. Birleşik saç, pelerin ve ekipman tek görsel ağıyla birlikte esneyebilir. Yanlış eklem ayarı ve yüksek hareket miktarında katlanma olabilir. WebGL olmadan ağ modu dışa aktarılmaz; hazırlanmış kareler kullanılabilir.

35 Node testi ve dokuz Python testi; pelvisin kol/bacak etkisinden ayrılması, bacak genişliği, varsayılan güçte ağ üçgenleri, temas/taşıma fazları, atlas sarılması, dört klipli HD export, güç zamanlaması ve menzil hesabını kapsar. Testler görsel kaliteyi puanlamaz. Tarayıcıdan alınan gerçek Sera paketi ve kareleri ayrıca kontrol edilir. Hareketli örnekler: [yürüyüş](public/previews/sera-walk.webp), [güç](public/previews/sera-cast.webp).

Unity Editor bu bilgisayarda bulunmadığı için C# derlemesi ve prefab davranışı Unity içinde henüz doğrulanmadı. Satışa sunulacak karakter setinde katmanlı iskelet veya sanatçı tarafından hazırlanmış kareler, gerekli yönler ve hedef oyunda animasyon incelemesi gerekir. Mevcut tek görsel modu sınırlı bir ön görünüm prototipidir.

Hikâye ve karakterler: [STORY.md](STORY.md).

## Üretime bağlı katmanlı mod — v0.8

Karakter seti üretiminden gelen kaynakta on görünür parça hazırlanır ve her parça ayrı dönüşümle çizilir. Gövde kol ağırlıklarıyla esnetilmez. Rig eklemleri görünür alfa sınırına göre tahmin edilir; JSON/Unity hiyerarşisi üzerinde düzeltilebilir. Bu bir otomatik profesyonel anatomik rig değildir. Görselde olmayan dirsek/omuz yüzeyleri tamamlanmadığından eklem açıldığında boşluk oluşabilir. Yön adayları ayrıca farklı kıyafet veya yanlış yön üretebilir. Kritik çerçeve/uzuv uyarısı olan adayda animasyon engellenir.

Katmanlı Unity seti düzenlenebilir kemikleri ve Transform kliplerini, önceki animasyon paketi ise tarayıcıda işlenmiş PNG karelerini taşır. İki modun hareketleri birebir aynı değildir. İlkinde web VFX bulunmaz. Gerçek yerel model çıktıları ve kabul sonucu için [GENERATION-ACCEPTANCE.md](GENERATION-ACCEPTANCE.md) dosyasına bak.
