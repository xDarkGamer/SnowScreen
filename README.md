# SnowScreen ❄️

Tamamen ücretsiz ve %100 yerel (offline) çalışan, Electron + Vite + React + TypeScript tabanlı masaüstü ekran üstü çizim, görsel arka plan temizleme ve GIF aracı.

## Özellikler

- **Şeffaf Ekran Üstü Overlay & Click-Through Modu:**
  - **Çizim Modu (Aktif):** Fare tıklamaları SnowScreen üzerinde yakalanır; serbest çizim, şekil ekleme ve görsel/GIF düzenleme yapılır.
  - **Geçiş Modu (Click-Through):** Çizimler, görseller ve GIF'ler ekranda kalırken tıklamalar arkadaki uygulamalara/oyunlara/tarayıcıya geçer. Yüzen araç çubuğunun üzerine gelindiğinde tıklamalar otomatik tekrar yakalanır.
- **Global Kısayollar:**
  - `Ctrl+Shift+D`: Çizim Modu ↔ Geçiş Modu (Click-Through)
  - `Ctrl+Shift+H`: Tüm overlay'i (çizimler + araç çubuğu) gizle / göster
  - `Ctrl+Shift+C`: Tuvali temizle (Geri alınabilir — `Ctrl+Z`)
- **Sistem Tepsisi (System Tray):** Kar tanesi ikonlu tepsi menüsü (Göster/Gizle, Mod Değiştir, Tuvali Temizle, Çıkış).
- **Çizim ve Şekil Araçları:** Kalem, Fosforlu Kalem, Silgi, Ok, Dikdörtgen, Daire, Çizgi, renk paleti + özel renk seçici, fırça kalınlığı kaydırıcısı, `Ctrl+Z` / `Ctrl+Y` geçmişi.
- **Görsel Yükleme & Offline Arka Plan Temizleme:** Sürükle-bırak, dosya seçici veya `Ctrl+V` ile görsel ekleyin; `@imgly/background-removal` (yerel WASM/ONNX) ile tek tıkla şeffaf PNG'ye dönüştürüp indirin. Opaklık ve katman sırası (öne/arkaya) kontrolleri.
- **GIF Oynatıcı & Anlık Hız Kontrolü:** `gifuct-js` ile kare bazlı ayrıştırılan GIF'leri `0.25x` – `4.0x` arasında anlık hızlandırın/yavaşlatın ve oynatıp duraklatın.
- **Kaydetme & Dışa Aktarma:**
  - Şeffaf PNG kaydetme
  - `desktopCapturer` ile masaüstü + SnowScreen birleşik tam ekran görüntüsü kaydetme
  - `.snow` (JSON) proje kaydetme ve geri yükleme
- **3 Hazır Tema + Kar Yağışı Easter Egg:** `Frost` (buzlu cam), `Midnight` (minimalist koyu), `Neon Cyber` (mor/camgöbeği neon) temaları `localStorage` üzerinde saklanır. Araç çubuğundaki kar tanesi butonuyla hafif kar yağışı efekti açılıp kapatılabilir.

## Windows Kurulumu (`.exe`)

Hazır Windows kurulum dosyalarını doğrudan **[GitHub Releases](https://github.com/xDarkGamer/SnowScreen/releases)** sayfasından indirip kurabilirsiniz:

- **`SnowScreen-Setup-x.y.z.exe`**: Standart Windows kurulum sihirbazı (Masaüstü ve Başlat Menüsü kısayolu oluşturur).
- **`SnowScreen-Portable-x.y.z.exe`**: Kurulum gerektirmeyen tek dosya taşınabilir sürüm.

## Geliştirici Kurulumu ve Çalıştırma

```bash
npm install
npm run dev
```

### Üretim Derlemesi ve `.exe` Paketleme

```bash
npm run build        # TypeScript kontrolü + Electron ve Vite derlemesi
npm run start        # Derlenmiş Electron uygulamasını başlat
npm run package:win  # Windows kurulum (.exe) ve taşınabilir (.exe) paketlerini üret
```