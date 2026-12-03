# 2D animasyon — v0.4

Bu sürüm tek görselin bölgelerini döndürerek animasyon oluşturur; her kareyi yeniden çizen bir AI/video modeli kullanmaz. Önden, ayakta, uzuvları ayrık ve şeffaf arka planlı karakterler için tasarlanmıştır. Baş, gövde, kollar, üst bacaklar ve alt bacaklar dikdörtgen bölgelerle ayrılır. Eklem yerlerinde boşluk veya üst üste binme görülebilir; pelerin, çapraz kollar, geniş aksesuarlar ve yandan görünüş daha fazla ayar gerektirir. Anatomik bölgeler otomatik tanınmaz.

## Atölyede kullan

1. **Karaktere hayat ver** panelinde Idle / Walk / Jump hareketini seç. Oynat veya kare kaydırıcısını kullan.
2. **Bölge çizgileri**ni aç. **Gövde ve eklem bölgeleri** bölümünde başın alt sınırını, kalça çizgisini ve her kolun genişliğini ayarla. Hareket miktarını azaltarak kesikleri sınırlayabilirsin.
3. 8 / 12 kare, 8 / 12 / 16 FPS ve 128 / 256 piksel seç. Kare sayısı / FPS bir klibin süresini belirler. Bekleme ve yürüme döngü, zıplama tek oynatım olarak hazırlanır.
4. **Animasyonlu Unity paketini indir**. Üç hareket her zaman birlikte paketlenir; seçili hareket yalnızca önizlemeyi değiştirir. **Yalnızca sprite sheet indir** üç klibin atlasını indirir.
5. Karakteri kalp düğmesiyle kaydet. Bölge, hareket, hız ve kare ayarları koleksiyonda karakterle birlikte tutulur. Farklı bir karakter açmadan önce kaydet.

Tüm karelerde aynı ölçek ve çerçeve kullanılır; kaynak görselin tabanı normalize `(0.5, 0.2)` konumundadır. Statik paketin kırpma/pivot/boyut ayarları animasyona uygulanmaz; animasyon kendi kare boyutunu ve sabit çerçevesini kullanır. PPU ve yatay çevirme ortaktır. Boşluk, kol ve kafa hareketlerine pay bırakır. Görselin tamamı şeffaf olmalı; opak arka plan da karakterle birlikte parçalara ayrılır.

## Unity’de kullan

1. ZIP içindeki `Assets` klasörünü Unity projesine kopyala. Derleme tamamlanınca **Tools → CharacterForge → Build animation prefabs** çalıştır.
2. Oluşturulan `GeneratedAnimation/Animated.prefab` dosyasını sahneye ekle. Her yeniden oluşturma yeni klasör kullanır; önceki varlıklar korunur. Aynı adla yeni paket kopyalamak kaynak kareleri değiştirir; farklı tasarımı ayrı tutmak için atölyede adını değiştir.
3. Animator varsayılanı `idle`; `Speed` float değeri 0.1 üstünde `walk`, 0.1 altında `idle` seçilir. `Jump` trigger’ı zıplamayı başlatır; klip sonunda idle’a döner, Speed gerekiyorsa yürümeyi seçer.

Örnek oyun kodunda Animator referansıyla:

```csharp
animator.SetFloat("Speed", Mathf.Abs(horizontalInput));
// Karakterin zıplamasına karar verdiğin anda:
animator.SetTrigger("Jump");
```

Dünya konumunu değiştiren fizik veya oyuncu denetleyicisi eklenmez. Zıplamadaki dikey hareket karelere işlenir; fizik tabanlı zıplamayla birlikte kullanırken bunu hesaba kat. Bu paket düzenlenebilir Unity kemik rig varlığı üretmez; hareketler PNG karelerine işlenmiştir.

Unity aracı ayrı kare PNG’lerini Sprite olarak içe aktarır, `.anim` klipleri ve Animator Controller oluşturur. Otomatik atlas dilimleme veya 2D Sprite paketi gerekmez. `SpriteSheet.png` satırları yukarıdan aşağıya idle, walk, jump; her satır soldan sağa kare sırasındadır. `animation-set.json` FPS, kare yolları, döngü bilgisi, kaynak türü ve sabit pivotu taşır. Sprite sheet diğer motorlarda kullanmak için de pakete eklenir.

## Doğrulama ve sınırlar

Tarayıcıda oynatma, kare seçimi, ayar kaydı ve iki indirme yolu kontrol edildi. 12 karelik üç klibin 36 PNG’si atlasla piksel bazında karşılaştırıldı; her klipte farklı hareket kareleri ve şeffaf dış kenar payı doğrulandı. Node testleri bölge kapsamını, döngü kapanışını, zıplama dönüşünü, kare sırasını, doğrulamayı ve HTTP ZIP çıktısını kapsar.

Unity Editor bu bilgisayarda bulunmadığı için C# aracının derlenmesi ve prefabın oyun içinde çalışması henüz doğrulanmadı. Hedef projede kontrol edilmelidir.

Unity API referansları: [AnimationUtility.SetObjectReferenceCurve](https://docs.unity3d.com/6000.0/Documentation/ScriptReference/AnimationUtility.SetObjectReferenceCurve.html), [AnimatorController.CreateAnimatorControllerAtPath](https://docs.unity3d.com/6000.0/Documentation/ScriptReference/Animations.AnimatorController.CreateAnimatorControllerAtPath.html).
