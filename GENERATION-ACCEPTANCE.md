# Gerçek yerel üretim testi — 4 Aralık 2026

Bu rapor yalnızca eski yerel SD 1.5 motorunu değerlendirir. Yeni Gemini proje hattının test kapsamı için [PROJECT-ACCEPTANCE.md](PROJECT-ACCEPTANCE.md) dosyasına bak.

Bu kayıt hazır konseptlerden veya sohbet içindeki görsel üretiminden alınmadı. Uygulamanın `/api/generate` isteği, kurulu Stable Diffusion 1.5, yerel Türkçe çeviri ve U2NetP ile gerçek GPU çıkarımı çalıştırdı. Ücretli servis kullanılmadı. Test makinesi GTX 1650; her iş ayrı Python sürecinde çalıştı.

## İstekler ve sonuçlar

| Test | Ayarlar | Süre | Gözlenen sonuç | Görsel kabul |
| --- | --- | --- | --- | --- |
| Sera, ilk kontrol | Tek görsel, 16 adım, seed 20261204 | 103,17 sn | Önden istenmesine rağmen arkaya dönük karakter ve orman fonu | Başarısız |
| Sera, karakter seti | 3 aday, 16 adım, seed 20261205 | 107,79 sn | Baş kadraj dışında; üç adayda kıyafet değişiyor, gerçek yan/arka dönüş yok | Başarısız |
| Aras, karakter seti | 3 aday, 16 adım, seed 20261206 | İş kesildi | Yön adaylarından biri modelin güvenlik filtresine takıldı; filtre kapatılmadı | Tamamlanmadı |
| Veyra, karakter seti | 3 aday, 16 adım, seed 20261207 | 101,00 sn | Üç dosya ve katmanlar oluştu; yan/arka istekleri yine ön görünüm verdi, yüz/kıyafet değişti | Başarısız |

Sera: kızıl saçlı yetişkin kadın izci, yeşil deri ceket, krem gömlek, koyu pantolon ve botlar. Aras: kısa kahverengi saçlı yetişkin erkek muhafız, bordo yelek, bronz zırh ve botlar. Veyra: siyah saçlı yetişkin kadın büyücü, lacivert/fildişi ceket, gümüş kemer ve botlar. İstekler aynı dört renkli kontrol paletini kullandı; modelin metin ve kıyafet uyumu ayrıca başarısız görüldü.

İlk kontrolden sonra poz ve beyaz fon talimatları metnin başına taşındı. Bu, teknik metin bütçesi testini geçirdi; görsel başarı sağlamadı. Yön adayları, modelin ürettiği ön çizimi img2img koşulu olarak kullanır. Her yön için ayrı çıkarım yapılır; aynı görseli çevirip yeni yönmüş gibi sunma yapılmaz. SD 1.5'in bu şekilde güvenilir karakter dönüşü üretmediği testte görüldü.

## Çalıştığı doğrulanan akış

- Metin → gerçek yerel çıkarım → arka plan maskesi → görünür parça katmanları → tahmini eklemler → animasyon önizlemesi.
- Veyra çıktısı tarayıcıda **Son yerel üretimi aç** ile açıldı. Üç aday seçilebildi; görünüm ve iskelet inceleme bekliyor etiketi gösterildi.
- Tarayıcıdan alınan karakter seti ZIP'inde üç kaynak PNG, 30 görünür parça, üç rig JSON'u ve Unity Editor oluşturucu bulundu. CRC, parça boyutları ve görünür kaynak bölgesinin katmanlardan yeniden oluşması kontrol edildi.
- Ayrı katmanlardan üretilen dört klipli PNG animasyon paketi indirildi; yöntem `layered-cutout` olarak doğrulandı. [Gerçek yerel Veyra yürüyüş çıktısı](public/previews/veyra-local-walk.webp) bu paketin karelerinden kodlandı; elle düzeltilmedi.
- 35 Node testi ve dokuz Python testi geçti. Bunlar veri ve akış testleridir; görsel kalite testinin yerine geçmez.

## Henüz sağlanmayanlar

Profesyonel karakter kalitesi, güvenilir yan/arka poz, yönler arasında kimlik tutarlılığı ve gizli vücut yüzeylerinin tamamlanması sağlanmadı. Katmanlar öğrenilmiş anatomik segmentasyonla çıkarılmıyor; görünür pikseller tahmini insan oranlarıyla ayrılıyor. Görselde olmayan kısımlar çizilmediği için büyük hareketlerde eklem boşlukları oluşabilir. Bu parçalama tek başına profesyonel rig sayılmaz.

Unity oluşturucu düzenlenebilir kemik hiyerarşisi, dört Transform animasyon klibi, Animator ve ayrı yön prefabları hazırlar. Editor bu bilgisayarda bulunmadığından derleme/oyun içi doğrulama **yapılamadı**. Build/Validate menüleri eklenmesi, Unity testinin geçtiği anlamına gelmez. Web güç efektleri katmanlı prefabda yoktur; ayrı PNG animasyon paketine işlenir.

DreamShaper 8 indirme kaynağına bu oturumda yapılan bağlantı da SSL el sıkışma zaman aşımıyla sonuçlandı. Kurulu model değiştirilmedi; daha güçlü modelin kalitesi burada doğrulanmadı. Yeni model tek başına yön tutarlılığını garanti etmez. Kontrollü poz/kimlik koşullandırması ve çok yönlü karakter verisiyle eğitilmiş bir üretim hattı hâlâ gereklidir.

**Sonuç:** Üretim hattı teknik bir taslak olarak çalışıyor; mevcut ücretsiz modelle satışa uygun otomatik karakter üretimi kabul testini geçmedi.

## Arayüzden ek Aras denemesi

**Karakter oluştur** düğmesine doğrudan Türkçe metin yazılarak ikinci Aras testi yapıldı. Tam kapalı bordo/bronz zırhlı yetişkin erkek muhafız ve baştan ayağa kadraj istendi; 16 adım, rastgele seed **1181842601** kullanıldı. İstek tamamlandı, üç aday ve onar katman oluştu, kayıt koleksiyona eklendi. Ancak model insan yerine çoklu başsız kıyafet görünümleri çizdi. Çerçeveye temas ve geniş siluet uyarıları oluştu. Bu görsel kabulü de **başarısızdır**. Sonrasında bu tür kritik uyarılarda animasyon engellendi; kaynak seti incelemek için indirme açık kalır.
