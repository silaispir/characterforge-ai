# Animasyon — v0.6

## Kesintisiz ağ animasyonu

Tek görsel artık dikdörtgenlere kesilmez. Görsel, ortak köşelerden oluşan 24×40 hücreli bir doku ağına bağlanır. Baş, gövde, kol ve bacak etkileri sürekli ağırlıklarla harmanlanır. Yürümede ayaklar kaldırma, taşıma ve parmak ucundan itiş yaylarını izler; döngü boyunca zemine sabitlenmez. Önden görünümde diz bükülmesi perspektif kısalmasıyla yansıtılır. Diğer hareketlerde iki kemikli IK kullanılır. Zıplamada çömelme, yükselme ve iniş ayrı aşamalardır. Hareketler tarayıcıda WebGL ile çizilir; internet veya AI çağrısı yapılmaz.

Bu yöntem çizimde olmayan yeni yüzleri ve yan pozları oluşturmaz. Önden, nötr ve uzuvları belirgin karakterler için küçük hareketlere uygundur. Pelerin ve saç gibi bitişik çizilmiş parçalar uzuvlarla birlikte esneyebilir. Anatomik eklemler otomatik tanınmaz. Hareket miktarını düşürmek ve etki bölgelerini ayarlamak gerekebilir. Büyük hareket miktarlarında veya yanlış eklem ayarında ağ katlanabilir; çıktıyı incele. WebGL yoksa ağ çıktısı alınmaz; sprite sheet modu kullanılabilir.

1. **Karaktere hayat ver** panelinde Idle / Walk / Jump seç.
2. **Ağı göster** ile yapıyı incele. **Deformasyon ve eklem ayarı** bölümünden baş, kalça ve kol etkilerini ayarla.
3. Oynat veya kare kaydırıcısını kullan. 4 / 6 / 8 / 12 / 16 kare ve 8 / 12 / 16 FPS seçilebilir. Klip süresi kare sayısı / FPS’dir.
4. Çıktı kareleri 128 / 256 / 512 piksel olabilir. 512 pikselde atlas sınırı nedeniyle en fazla 8 kare desteklenir. Hazır konseptler 512 piksel, 8 kare, %65 hareket ve %90 adım büyüklüğüyle açılır. Adım büyüklüğü yürüme döngüsünü etkiler.

Tüm ağ kareleri aynı çerçeveyi korur; kaynak görselin tabanı normalize `(0.5, 0.16)` konumundadır. Statik sprite’ın kırpma ve pivot ayarları animasyona uygulanmaz. PPU ve yatay çevirme ortaktır. Ayarlar karakteri kaydedince korunur.

## Gerçek karelerle animasyon

Sanatçı tarafından çizilmiş hareketler için **Gerçek animasyon karelerini içe aktar** bölümünü kullan. PNG en fazla 8 MB ve 4096×4096 olabilir. Kareler eşit boyutlu, boşluksuz bir ızgara oluşturmalı; görselin boyutları sütun/satır sayılarına tam bölünmelidir.

- Sütun sayısı her klibin kare sayısını belirler: 4 / 6 / 8 / 12 / 16.
- Toplam satırı ve Idle / Walk / Jump için kullanılacak satırları seç. Aynı satır farklı kliplere atanabilir.
- Her klip soldan sağa oynatılır. Çok satıra yayılan tek klip, aralıklı atlas veya değişken boyutlu kareler desteklenmez.
- Orijinal kareler yeniden çizilmez veya deforme edilmez. Kare boyutu çıktı boyutuna sığdırılır; en-boy oranı korunur. Piksel kenarları için nearest filtre kullanılır.
- Pivot alt merkez veya merkez seçilebilir. Kaynak sheet, eşleştirmeler ve ayarlar karakterle birlikte kaydedilir. Büyük sheet kayıtları daha fazla tarayıcı alanı kullanır.
- **Tek görsel animasyonuna dön** ile ağ moduna dön.

512 piksel çıktı için en fazla 8 sütun kullan; daha çok karede 256 piksel seç. Kaynakta bulunmayan hareketler bu modda da oluşturulmaz. Profesyonel görünüm, kaynak karelerin çizimi ve kareler arasındaki tutarlılığa bağlıdır.

## Unity’ye aktar

1. **Animasyonlu Unity paketini indir** ile her üç klibi al. Önizlemede seçilen klip paketin içeriğini değiştirmez. **Yalnızca sprite sheet indir** üç satırlı atlası verir: üstten alta idle / walk / jump.
2. ZIP içindeki `Assets` klasörünü Unity projesine kopyala. Derleme bitince **Tools → CharacterForge → Build animation prefabs** çalıştır.
3. `GeneratedAnimation/Animated.prefab` dosyasını sahneye ekle. Araç `.anim` kliplerini ve Animator Controller’ı oluşturur. Yeniden çalıştırma ayrı klasör kullanır. Aynı adla yeni paket kopyalamak kaynak kareleri değiştirir; tasarımları ayırmak için adlarını değiştir.

Animator’da `Speed` float değeri 0.1 üstünde walk, 0.1 altında idle seçilir. `Jump` trigger’ı tek oynatımlı jump klibini başlatır; sonunda idle’a döner. Oyun kodunda örnek:

```csharp
animator.SetFloat("Speed", Mathf.Abs(horizontalInput));
animator.SetTrigger("Jump"); // Sadece zıplama başladığı anda çağır.
```

Fizik, oyuncu denetleyicisi veya Unity kemik rig varlığı eklenmez. Zıplamanın görsel yüksekliği karelere işlenmiştir; fizik tabanlı zıplamayla birlikte kullanırken hesaba kat. Ayrı PNG kareleri içe aktarıldığı için atlas dilimleme veya 2D Sprite paketi gerekmez. `animation-set.json` yöntem, kaynak türü, pivot, zamanlama ve kare yollarını taşır.

## Görsel kaynak ve kalite

Luna, Sera, Aras ve Veyra konseptleri sohbet içindeki görsel üretimiyle oluşturulmuştur; yerel Stable Diffusion/DreamShaper çıktısı değildir. Uygulama bunu **Hazır konsept · AI çizimi** olarak etiketler. Yerel motorun yeni betimlemelerde aynı kalitede sonuç vereceği garanti edilmez. Yeni kurulum DreamShaper 8 profilini indirir; mevcut temel SD 1.5 kurulumunda `npm run setup:local` ile yükseltilir. Kurulum tamamlanana kadar eski model kullanılabilir.

Bu geliştirme oturumunda Hugging Face indirmesi ağda kesildi; ek ağ izni kapalı olduğundan yeni ağırlıklar indirilemedi. Bu bilgisayarda DreamShaper üretimi henüz doğrulanmadı. Hazır konsept ve WebGL animasyonu model indirmeden çalışır.

## Kontroller

Node testleri ağırlıkların toplamını/sürekliliğini, sıfır harekette kaynak koordinatlarını, IK uzunluklarını, serbest ayak yolunu ve adım yüksekliğini, döngü kapanışını, varsayılan hareket miktarında ağ üçgenlerini, sheet koordinatlarını ve ZIP doğrulamasını kapsar. Unity Editor bu bilgisayarda yok; C# derlemesi ve oyun içi prefab davranışı hedef projede denenmelidir.

Referanslar: [DreamShaper 8 model kartı](https://huggingface.co/Lykon/dreamshaper-8), [Unity animasyon eğrileri](https://docs.unity3d.com/6000.0/Documentation/ScriptReference/AnimationUtility.SetObjectReferenceCurve.html).

Ay Kırığı hikâyesi ve oynanabilir hareket testi için [STORY.md](STORY.md) dosyasına bak.
