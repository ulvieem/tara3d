# Tara3D

Telefon kamerasıyla nesne tarayıp 3D yazıcı için gerçek ölçülü (mm) STL üreten web uygulaması. iPhone Safari ve Android Chrome'da çalışır, kurulum gerektirmez. Fotoğraflar telefondan çıkmaz: sunucu yoktur, bütün hesap cihazda yapılır.

## Yayına alma

1. Depoda **Settings > Pages** sayfasını aç. **Source: Deploy from a branch**, dal: `main`, klasör: `/ (root)`.
2. Bir iki dakika sonra çıkan `https://<kullanıcı>.github.io/<depo>/` adresini iPhone'da Safari ile aç.
3. İstersen **Paylaş > Ana Ekrana Ekle** ile uygulama gibi kullan. İlk açılıştan sonra internetsiz de çalışır.

Ücretsiz GitHub hesabında Pages yalnızca herkese açık depolarda çalışır. Kamera için adresin `https` olması gerekir.

## Kullanım

1. [`mat.pdf`](mat.pdf) dosyasını A4'e **%100 ölçekte** bas, düz bir zemine ya da kartona yapıştır. Kâğıttaki 100 mm cetveli ölç; farklıysa değeri uygulamadaki mat sayfasına yaz.
2. Nesneyi matın ortasındaki 110 × 190 mm boş alana koy ve oynatma.
3. **Yeni tarama** ile çevresinde üç yükseklikten dolan. Yeni bir açıya gelip sabit durunca kare kendiliğinden çekilir. 30-40 kare hedefle.
4. Kaliteyi seçip modeli oluştur. Boyutu ayarla, gerekirse alttan kes, STL'yi dilimleyicine gönder.

iPhone'un kendi Kamera uygulamasıyla çekilmiş fotoğraflar da **Fotoğraflardan oluştur** ile kullanılabilir. Hepsini aynı yakınlaştırmayla (1x) çek.

### İyi sonuç için

- Mat, desenli yüzeyler en iyisidir. Cam, ayna ve saydam nesneler taranamaz.
- Düz renkli ya da parlak nesnede **Düz veya parlak** seçeneğini kullan. Bu yöntem yalnız dış hattı görür; kâse içi gibi çukurlar dolu çıkar.
- Beyaz nesnenin altına, matın boş alanına, renkli kâğıt koy.
- Yaygın, eşit ışık kullan. Nesnenin altı görünmediği için taban düz kapatılır.

## Nasıl çalışır

| Aşama | Dosya | Yöntem |
|---|---|---|
| Mat | `js/mat.js` | 20 kodlu işaret, bağımlılıksız PDF |
| Algılama | `js/algila.js` | Uyarlamalı eşik, alt piksel köşe |
| Kamera | `js/poz.js` | Odak ve bozulmayı da çözen demet ayarlaması |
| Nesne ayırma | `js/maske.js`, `js/zemin.js` | U2Net-p, temiz zemin mozaiği, ortak renk modeli |
| Hacim | `js/hacim.js` | Görsel kabuk, çok görüntülü derinlik (ZNCC, SGM), TSDF |
| Mesh | `js/mesh.js` | Yürüyen dörtyüzlüler, Taubin, kuadrik sadeleştirme |

## Ölçülen doğruluk

Poly Haven modellerinden üretilen 42'şer **sentetik** fotoğrafla, Normal kalitede, gerçek yüzeye uzaklık:

| Nesne | Medyan | %90 |
|---|---|---|
| Desenli taş kedi, 110 mm | 0,23 mm | 0,43 mm |
| Boyalı cüce, 130 mm | 0,41 mm | 1,75 mm |
| Beyaz büst, beyaz kâğıtta, 140 mm | 0,62 mm | 3,78 mm |
| Parlak porselen sürahi, 100 mm | 0,43 mm | 3,81 mm |

Gerçek telefonda bulanıklık, kâğıt kıvrılması ve odak değişimi hatayı artırır.

## Geliştirme

Derleme adımı yoktur. `python3 -m http.server` ile aç, `node test/calistir.mjs` ile testleri çalıştır. Yayındaki dosyalar değişince `sw.js` içindeki `SURUM` değerini artır; yoksa telefonlar eski sürümü kullanır.

## Üçüncü taraf bileşenler

- [three.js](https://github.com/mrdoob/three.js) 0.188 (MIT), yalnız kullanılan parçalar paketlendi
- [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 1.31.1 (MIT). `ort-wasm-simd-threaded.mjs` içinde `maximum:65536` değeri `maximum:12288` yapıldı: işçi başına adres alanı 768 MB ile sınırlı
- [U²-Net](https://github.com/xuebinqin/U-2-Net) u2netp modeli (Apache 2.0), [rembg](https://github.com/danielgatis/rembg) sürümünden
- Örnek tarama: [Poly Haven](https://polyhaven.com/a/concrete_cat_statue) modeli (CC0)
