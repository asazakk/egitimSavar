<p align="center">
  <img src="icons/icon-128.png" alt="egitimSavar" width="128">
</p>

<h1 align="center">egitimSavar</h1>

<p align="center">
  Uzaktan Eğitim Kapısı ve Udemy videolarını senin yerine izler.<br>
  <b>Firefox 128+</b> · <b>Chrome 111+</b>
</p>

---

## Ne yapar

- **Uzaktan Eğitim Kapısı** (SCORM/Storyline + Video.js) ve **Udemy / Udemy Business** (`*.udemy.com`) destekler
- Videoyu hızlandırır, sesi kapatır, sonraki slayt/derse geçer
- UEK'te **Gönder**, **Sıra Sizde** ve “izlemeye devam” ekranlarını; Udemy'de değerlendirme penceresini, makale derslerini ve “sonraki ders” ekranlarını geçer
- Sekme arkadayken de oynatmaya devam eder
- Gerçek sınav ve Udemy quiz/alıştırmalarında durur; cevap sende
- Birden fazla monitöre veya sekmeye eğitim dağıtır
- Canlı durumu simgede, sekmede ve raporda gösterir

## Platform mimarisi

Platforma özgü kurallar çekirdek motordan ayrılmıştır:

- `platforms.js` — alan adı, URL sınıflandırma, katalog/oturum anahtarı ve adaptör kayıt defteri
- `adapters/uek.js` — Uzaktan Eğitim Kapısı adaptörü (SCORM/Storyline + Video.js)
- `adapters/udemy.js` — Udemy & Udemy Business adaptörü (SPA video/makale/interstitial/quiz/tamamlama)
- `content.js` — platformdan bağımsız oynatma, raporlama, odak koruması ve sekme simgesi motoru

## Kurulum

### Firefox

Geçici yükleme; Firefox kapanınca silinir.

1. Adres çubuğuna `about:debugging#/runtime/this-firefox` yaz
2. **Geçici Eklenti Yükle…** → bu klasördeki `manifest.json`
3. `about:addons` → egitimSavar → **İzinler** → site erişimini aç
4. Eğitim sekmesini yenile

### Chrome

Kalıcıdır.

1. Adres çubuğuna `chrome://extensions` yaz
2. **Geliştirici modu**nu aç → **Paketlenmemiş öğe yükle** → bu klasör
3. Eğitim sekmesini yenile

> Eski **UEK Otomatik İzleyici** yüklüyse kaldır.

## Kullanım

Eğitim sekmesini aç, bırak. Simgeye tıklayınca canlı durum görünür.

| Simge | Anlam |
|---|---|
| Yeşil sayı | Çalışan pencere |
| Turuncu `?` | Sınav, cevap bekliyor |
| Kırmızı `!` | Takıldı ya da hata |
| Gri sayı | Sırada bekleyen |

**Durdurmak için:** simge → üstteki anahtarı kapat (pasife al) veya **Rapor** → **Tümünü durdur**.

## Birden fazla ekran

1. Pencereyi bir monitöre taşı → **Bu ekranı kaydet** (her monitör için tekrarla)
2. Katalogda **Bu sayfadaki eğitimleri bul**
3. **Seçilenleri ekranlara dağıt**

Eğitim bitince pencereyi kapat; sıradaki aynı ekranda açılır. Kayıtlı ekran yoksa en fazla 3 pencere açılır.

## Rapor

Canlı takip, olay günlüğü ve kod inceleme notları. **JSON dışa aktar**, **Raporu temizle**, **Tümünü durdur** düğmeleri var. Son 40 pencere ve pencere başına son 300 olay saklanır.

## Kalıcı Firefox paketi

```
npx web-ext build --source-dir .
```

`web-ext-artifacts/` içindeki `.zip` dosyasını `.xpi` yap → `about:addons` → dişli → **Dosyadan eklenti yükle…**. İmzasız paket reddedilirse AMO'da imzalat.

## Sürüm notları

<details>
<summary><b>1.8.2</b> · pasifte arka plan izleme kapalı, sekme ikonları düzeltildi</summary>

- Pasife alınca `page-guard` arka plan zorlamasını bırakır, medyayı duraklatır ve sayfaya gerçek görünürlük sinyali verir; içerik betiği onaylamadan koruma açılmaz
- “Tümünü durdur” ve pasif anahtarı tüm çerçevelere `storage` ile ulaşır; iframe içindeki oynatıcı da durur
- Sekme ikonları duruma göre netleşti: oynatılıyor (yeşil ▶), çalışıyor (mavi ●), duraklatıldı (turuncu ⏸), dokunma gerekli (turuncu ?), takıldı (kırmızı !)
- Duraklatıldı takıldan önce gösterilir; sınav/dokunma anında ikon ve heartbeat hemen güncellenir
- Aktif/pasif anahtarı ayrı kart yerine üst çubukta **Rapor** düğmesinin soluna kompakt toggle olarak taşındı

</details>

<details>
<summary><b>1.8.1</b> · pasife al anahtarı ve geliştirici bağlantıları</summary>

- Popup’a modern **Aktif / Pasif** anahtarı eklendi; kapalıyken otomasyon, sayfa koruması ve yeni eğitim açma durur, simgede `off` rozeti görünür
- Pasiften aktife alınca açık eğitim sekmelerinin yenilenmesi gerekir; anahtar `storage` üzerinden content ve page-guard ile senkron tutulur
- Popup altında geliştirici bağlantıları: [GitHub](https://github.com/asazakk) ve [Blog](https://abdurrahmansazak.tr)

</details>

<details>
<summary><b>1.8.0</b> · çoklu platform mimarisi ve Udemy desteği</summary>

- Platform kayıt defteri (`platforms.js`) ve adaptör mimarisi (`adapters/uek.js`, `adapters/udemy.js`) kuruldu; `content.js` platformdan bağımsız çekirdek motora ayrıldı
- Uzaktan Eğitim Kapısı davranışı (SCORM/Storyline, Video.js, Sıra Sizde, Gönder, Ctrl+Alt+.) `adapters/uek.js` altında birebir korundu
- Udemy ve Udemy Business (`udemy.com`, `*.udemy.com`) desteği eklendi: SPA ders takibi, 4x sessiz oynatma, arka planda oynatma koruması, interstitial / sonraki ders geçişi, makale dersleri, değerlendirme penceresini kapatma, quiz/alıştırma ekranında duraklatma ve %100 tamamlama tespiti
- Katalog tarama, manuel bağlantı yapıştırma, sekme/pencere dağıtımı ve canlı rapor ekranları UEK ve Udemy için ortak çalışır; her oturumda platform etiketi görünür
- `page-guard.js` Udemy'de yalnızca aktif `/learn/` oynatıcısında (quiz ve katalog dışı) medya koruması uygular

</details>

<details>
<summary><b>1.7.8</b> · İLERİ kısayolu Ctrl+Alt+.</summary>

- İLERİ tıklaması slaytı değiştirmezse, oynatıcının kendi kısayolu Ctrl+Alt+. sayfa dünyasında bir kez gönderilir. Tıklama işe yaradıysa ikinci kez basılmaz
- İLERİ düğmesi hiç bulunamayan ve medyası bitmiş slaytta, birkaç saniye sonra aynı kısayol denenir
- Sekme simgesi gözlemcisi durum güncellemesinde koparılıp yeniden bağlanmıyor; eğitim durunca gözlemci kapanıyor

</details>

<details>
<summary><b>1.7.7</b> · sekme simgesi duruma göre değişir</summary>

- Açık eğitim sekmelerinin simgesi duruma göre değişir: oynatılıyor, çalışıyor, duraklatıldı, sınav, takıldı, bağlantı yok, durduruldu
- Video durduğunda durum artık “çalışıyor” sayılmaz; sekmede ve raporda **Duraklatıldı** görünür

</details>

<details>
<summary><b>1.7.6</b> · kapaktaki oynat düğmesi</summary>

- Açılıştaki beyaz daire Video.js değil; `svg.play-icon` (`data-dv_ref="playIcon"`). Bu ikona ve üzerindeki düğmeye basılıyor, video sessiz başlıyor
- `clickPlayOverlay` artık hem ikonun hem de üst düğmenin tıklama sonucunu birlikte değerlendiriyor (yalnız host sonucunu döndürmüyor); ikon ile host aynı öğeyse ikinci kez tıklanmıyor
- `page-guard.js` içindeki `press()`, `getBoundingClientRect()` başarısız olursa (0,0) koordinatlı sahte fare/işaretçi olayları yollamak yerine yalnızca `el.click()` çağırıyor

</details>

<details>
<summary><b>1.7.2</b> · açılan videolar tam sesle çalmıyor</summary>

- Yeni açılan video varsayılan sesle (1) başlıyor ve sayfa sesi tekrar yükseltiyordu. Artık sayfa dünyasında ses zorlanır: öndeki sekmede 0, arkadaki sekmede en fazla 0.02
- Storyline `SetVolume` ve Video.js aynı politikayla kısılır
- Video eklendiğinde (MutationObserver, `play` olayı, 400 ms tarama) politika hemen uygulanır

</details>

<details>
<summary><b>1.7.1</b> · bitmiş eğitimin sekmesi kapanır</summary>

- Eğitim bitince (kabukta “tekrar katıl” ya da tamamlandı yazısı, tüm üniteler işaretli ya da video bitip sıradaki ders yok) birkaç saniye doğrulanır ve eklentinin açtığı sekme kapanır. Devam eden eğitimlere dokunulmaz
- Gizli sekmede sessiz video durmasın diye ses kısık (0.02) tutulur; tarayıcının `pause()` çağrısı hemen geri alınır. Kare pompası worker saatinde çalışır
- Katalog taramasında bitmiş görünen eğitimler işaretsiz gelir; açık sekmeye düşerlerse kapanır

</details>

<details>
<summary><b>1.7.0</b> · oturum ve sekme yönetimi</summary>

- Rapor ekranına **Sekmeye git** düğmesi eklendi. Sekme kimliği, pencere veya adres (`Uniq`) ile bulunur; sekme yoksa adresi yeni sekmede açılır
- Yeni açılan sekmeler kısa süre öne alınır (tarayıcı medyayı engellemesin diye), ardından kullanıcının sekmesine dönülür
- Gizli sekmede zamanlayıcılar kısıtlanmaz; `page-guard` zamanlayıcıları worker saatine taşır, ses bağlamı sessiz tutulur
- Popup’ta eğitim seçimi ve bağlantı işaretleme iyileştirildi

</details>

<details>
<summary><b>1.6.3</b> · sekmede eş zamanlı başlatma</summary>

- Popup’a **Eş zamanlı başlat** eklendi: işaretli her eğitim ayrı sekmede açılır ve diğerlerinden bağımsız ilerler
- Eklentinin açtığı sekmeler takip edilir; sekme kapanınca rapora yansır
- Zaten açık olan eğitimler tekrar açılmaz

</details>

<details>
<summary><b>1.6.2</b> · arka plan oynatma, yeni simge</summary>

- Sekme değişince eğitimin durması giderildi: `hasFocus()` yoklaması, arka planda duran `requestAnimationFrame` ve Chrome'un zamanlayıcı kısıtlaması ele alındı
- Yeni simge

</details>

<details>
<summary><b>1.6.1</b> · arka planda oynatma</summary>

`page-guard.js` sayfaya “görünür” der, blur olaylarını keser, arkadayken gelen duraklatmaları yok sayar.

</details>

<details>
<summary><b>1.6.0</b> · egitimSavar</summary>

Yeni ad ve arayüz. Video ortasındaki **Gönder** otomatik geçilir. Kimlik `egitimsavar@local`; eski eklentiyi kaldır.

</details>

<details>
<summary><b>1.5 ve öncesi</b></summary>

Canlı rapor ve rozet, Türkçe İLERİ/ÇIKIŞ eşleşmesi, ScormV2 modu, Sıra Sizde çözümü, ana sayfa/çıkış koruması.

</details>
