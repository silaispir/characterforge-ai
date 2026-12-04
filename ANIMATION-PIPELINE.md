# AI animasyon hattı — v0.13

## Düzeltilen davranış

Kartlar ve karakter editörü, kaydedilmiş klip varsa başlangıçta yürüyüşü seçer ve oynatır. Kullanıcının seçtiği hareket sonraki kart güncellemelerinde korunur. Tek seferlik güç animasyonları `Tekrar oynat` ile yeniden başlatılabilir. Yalnızca PNG varsa statik görsel olduğu açıkça belirtilir.

Her karakter kartındaki **AI hareketlerini üret**, eksik klipleri o karakterin kendi üretim planına göre işler. Mevcut referans PNG korunabilir; böylece kimlik çizimi için gereksiz bir ücretli istek gönderilmez. Kaynak `reference` olarak kaydedilir; AI ile yeniden çizilmiş gibi gösterilmez. Onay penceresi seçilen kaynağa göre tam görsel isteği sayısını gösterir. Her klip Gemini'nin çizdiği sekiz ayrı pozdan oluşur; görüntüyü esneterek hareket üretilmez.

Anahtarı görüntü üretmeden doğrulamak için `/api/gemini/check` Google model metadata erişimini kontrol eder. Bu test görsel üretmez ve görsel kotasının açık olduğunu iddia etmez. Model anahtarı yalnızca HTTP başlığında taşınır. Uygulama sahibinin anahtarı yedek olarak kullanılmaz.

429 yanıtındaki yapılandırılmış kota ayrıntıları, sıfır kota ile genel kota/istek sınırını ayırmak için değerlendirilir. Kullanıcıya yalnızca sabit hata kodu, güvenli model adı, boolean durumlar ve sınırlı bekleme süresi döner. Google'ın ham hata metni, proje kimlikleri ve anahtarlar dışarı aktarılmaz. 402 ödeme/kredi, 401 anahtar, 403 erişim ve 404 model hatası olarak ayrılır. Ücretli istekler otomatik tekrarlanmaz.

Üretim durursa tamamlanan klipler korunur; devam etmek yalnızca eksikleri ister. Web Locks ve IndexedDB sürüm denetimi korunur. Karttan indirilen test raporu, kaynak türünü, gerçek hazır kare sayılarını, istek durumlarını ve güvenli hata ayrıntılarını içerir; PNG verisi veya API anahtarı içermez. Aynı PNG'nin sürekli tekrarlanması teknik uyarı oluşturur; bu kontrol insan yürüyüşünü, anatomiyi veya satış kalitesini doğrulamaz.

## Doğrulama kapsamı

Kontroller: 69 Node testi (yerelde 68 geçti, Sharp kurulumu gerektiren 1 test atlandı), 12 Python/Pillow testi geçti; sözdizimi ve Vercel statik derlemesi geçti. HTTP uçtan uca testte uygulamanın kendi üretim kontrolcüsü, gerçek sunucu rotaları, Gemini istek oluşturucusu ve sahte test sağlayıcısı üzerinden yürüyüş ile güç için iki ayrı görsel isteği yaptı, sekizer kare kaydetti. Kota-sıfır hatası uçtan uca korundu ve yeni görüntü uydurulmadı. Duraklatma/devam, kaynak koruma ve tekrar istek sayıları da test edildi.

Bu oturumda tarayıcı kontrol aracı bulunmuyor ve sunucuda kullanıcı Gemini anahtarı yok. Gerçek Gemini görsel üretimi ve yeni sürümün tarayıcıdaki görsel kabulü yapılmış sayılmıyor. Eski anahtarlar güvenlik nedeniyle sohbetten tekrar kullanılmadı. Kullanıcı yalnızca anahtar aldığını, faturalandırma/kota durumunu bilmediğini belirtti. Son gerçek görsel denemeleri v0.11/v0.12 oturumlarında 429 ile durdu.

Resmî belgeler:
- https://aistudio.google.com/docs/image-generation
- https://aistudio.google.com/docs/pricing#gemini-nano-banana-2.1
- https://aistudio.google.com/docs/troubleshooting
