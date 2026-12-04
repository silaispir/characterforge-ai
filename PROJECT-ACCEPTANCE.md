# v0.11 canlı yayın testi — 4 Aralık 2026

Vercel: https://characterforge-ai.vercel.app/

Gerçek Gemini metin isteğiyle dört karakter, sekiz klip ve dört güç içeren üretim planı oluşturuldu. İlk görsel isteği Google HTTP 429 kota/istek sınırı hatasıyla durdu; sıfır görsel üretildi. Plan tarayıcıya kaydedildi. Önceki konseptler, canlı görsel üretim sonucu olarak gösterilmedi. Gerçek görüntü/animasyon ve Unity Editor kalitesi henüz kabul edilmedi. Alttaki v0.10 testleri ayrı teknik kapsamı anlatır.

# Proje hattı doğrulaması — 4 Aralık 2026

## Geçen kontroller

- 48 Node testi ve 12 Python testi geçti. Gerçek HTTP işleyicileri süreç içinde çalıştırıldı; harici Gemini cevapları test yanıtlarıyla sağlandı.
- İki ayrı kullanıcının isteklerinde farklı API anahtarları yalnızca ilgili Google istek başlığına gitti. Anahtar işleme payload'ına, API sonucuna, status yanıtına veya ZIP'e girmedi. Sahip anahtarına fallback yapılmadı.
- Kendi anahtarı olmayan, maliyet onayı olmayan veya onaylanan istek sayısı uyuşmayan istekte ücretli çağrı yapılmadı. İşleme bileşeni bulunmadığında Gemini'ye gidilmedi.
- Üç yön modunda tam üç istek; yarım işte ikinci isteğin hatasında üçüncü isteği göndermeme doğrulandı.
- Oyun planında karakter sayısı, benzersiz kimlikler ve güç/klip eşleştirmeleri doğrulandı. Model yanlış sayıda karakter döndürürse otomatik tekrar veya sessiz kadro değişimi yapılmadı.
- Sekiz karelik sheet'in okuma sırası, boyutları, alfa temizliği, boş kare/kenar uyarıları kontrol edildi.
- Tarayıcı testi ayrı **test sağlayıcılı** 4318 portunda yapıldı. İki test karakteri ve dört test klibi: 1 metin + 6 görsel isteği. Bunlar gerçek AI karakterleri değildir; geometri test resimleri kullanıldı. Google'a istek veya ödeme yapılmadı.
- Testte iki varlık tamamlandıktan sonra duruldu; sayfa yenilendiğinde anahtarın kaybolduğu ve projenin korunduğu görüldü. Dört eksik varlık tamamlandı; önceden tamamlananlar yeniden istenmedi. Toplam çağrı sayısı yine 1 metin + 6 görsel kaldı.
- Hareketli önizleme ve tek Unity ZIP indirmesi çalıştı. İndirilen arşivde 43 dosya, iki karakter, dört klip ve 32 kare bulundu. ZIP CRC ve anahtar içermemesi kontrol edildi. Tarayıcı hata günlüğünde hata görülmedi.

## Doğrulanmayanlar

Gerçek Gemini hesabı/anahtarı bu oturumda bulunmadığından üretim modeline gerçek ücretli çağrı yapılmadı. Model erişimi, gerçek karakter kalitesi, referans sadakati, sekiz pozun doğru çizilmesi, kareler arası kimlik ve anatomik tutarlılık henüz gözlenmedi. Hazır konseptler veya test resimleri Gemini başarısı olarak sunulmuyor.

Unity Editor kurulu değil; Editor C# derlemesi ve oyun içi klip davranışı henüz çalıştırılmadı. Testler profesyonel satış kalitesini onaylamaz. Uygulama yerel çalışıyor; kamuya açık dağıtım veya çok kullanıcılı barındırma yapılmadı.

## Gerçek kabul denemesi

Kullanıcı kendi anahtarını `/project.html` alanına girip küçük bir proje seçer: 1 karakter, bekleme/yürüme ve 1 güç klibi. Planı ve görsel isteği sayısını onayladıktan sonra çıkan çizim/animasyonlar, yön, kimlik, ayak teması ve efekt zamanlaması açısından incelenir. Aynı paket hedef Unity projesinde açılıp klipler ve tetikleyiciler denenir. Sonuçlar kayda geçirilmeden satışa hazır kabul edilmez.
