<div align="center">

<img src="assets/banner.svg" alt="SnowScreen Banner" width="100%" />

<br />
<br />

[![Windows Build](https://github.com/xDarkGamer/SnowScreen/actions/workflows/build-windows.yml/badge.svg)](https://github.com/xDarkGamer/SnowScreen/actions/workflows/build-windows.yml)
[![Latest Release](https://img.shields.io/github/v/release/xDarkGamer/SnowScreen?color=0ea5e9&label=S%C3%BCr%C3%BCm&style=flat)](https://github.com/xDarkGamer/SnowScreen/releases/latest)
[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20Cross--Platform-0284c7?logo=windows&logoColor=white)](https://github.com/xDarkGamer/SnowScreen/releases/latest)
[![License: MIT](https://img.shields.io/badge/Lisans-MIT-22c55e.svg)](LICENSE)
[![Tauri](https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&logoColor=0f172a)](https://v2.tauri.app/)
[![Rust](https://img.shields.io/badge/Rust-Stable-dea584?logo=rust&logoColor=0f172a)](https://www.rust-lang.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=0f172a)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

<p>
  <strong>Rust + Tauri v2 çekirdeğiyle ultra hafif, tamamen ücretsiz ve %100 yerel çalışan masaüstü ekran üstü çizim, tek tıkla arka plan silme, GIF hız kontrolü ve sahne preset aracı.</strong>
</p>

<p>
  <a href="https://github.com/xDarkGamer/SnowScreen/releases/latest/download/SnowScreen-Setup-2.0.2.exe">
    <img src="https://img.shields.io/badge/%E2%AC%87%EF%B8%8F_Windows_Kurulum_(.exe)-SnowScreen--Setup-0284c7?style=for-the-badge" alt="Windows Kurulum İndir" />
  </a>
  &nbsp;
  <a href="https://github.com/xDarkGamer/SnowScreen/releases/latest/download/SnowScreen-Portable-2.0.2.exe">
    <img src="https://img.shields.io/badge/%E2%9A%A1_Ta%C5%9F%C4%B1nabilir_(.exe)-SnowScreen--Portable-7c3aed?style=for-the-badge" alt="Taşınabilir Sürüm İndir" />
  </a>
</p>

<p>
  <a href="#-windows-kurulumu-exe">Kurulum</a> ·
  <a href="#-%C3%B6ne-%C3%A7%C4%B1kan-%C3%B6zellikler">Özellikler</a> ·
  <a href="#-klavye-k%C4%B1sayollar%C4%B1">Kısayollar</a> ·
  <a href="#-temalar--sahne-presetleri">Presetler</a> ·
  <a href="#-geli%C5%9Ftirici-kurulumu">Geliştirme</a>
</p>

</div>

---

## ✨ Öne Çıkan Özellikler

| Modül | Özellikler |
| :--- | :--- |
| **🦀 Rust + Tauri v2 & Ultra Hafif RAM** | Electron yerine native **Rust + WebView2** mimarisi. Tembel yüklenen `isnet_quint8` AI motoru, 10 kare/öğe sınırlı GIF önbelleği, kapalıyken bellekten tamamen düşen Kar/Spot/Lazer katmanları ve `1.5x` piksel oranı sınırı. |
| **🪟 Geçiş Modu & Çift Tıklayarak Taşıma** | **Geçiş Modu**nda başlar; diğer sekmelere ve uygulamalara doğrudan tıklayabilirsiniz. **Alt+Tab** veya başka pencereye geçişte Çizim Modu otomatik kapanır. **Win32 çift tıklama** algılama ile Geçiş Modundayken bile GIF/görsellere çift tıklayarak taşıyıp boyutlandırabilirsiniz! |
| **✏️ 7 Kalem Türü & Sunum Araçları** | Normal, Fosforlu, Neon Parlama, Kaligrafi (hıza duyarlı), Kesikli Çizgi, Gökkuşağı ve **Lazer (2 sn sonra solan mürekkep)** fırçaları + **Çizgi Yumuşatma (Stabilizer)**, `Shift` düz çizgi/açı hizalama, **Metin (`T`)**, **Numaralı Adım Rozetleri (`N`)**, **Spot Işığı (`S`)** ve **Beyaz/Kara Tahta (`B`)**. |
| **🎄 Çözünürlük Uyumlu Sahne Presetleri** | Ekran boyutunu algılayıp köşelere orantılı yerleşen 5 hazır sahne: **Yılbaşı Gecesi** (çam ağaçları, ışık çelengi, 2027 rozeti), **Kış Harikalar Diyarı**, **Cyber Streamer HUD**, **Sakura Baharı** ve **Sunum & Ders Stüdyosu**. |
| **🪄 Offline Arka Plan Silme (PNG)** | Yerel dosya seçici, sürükle-bırak veya `Ctrl+V` ile JPG/PNG/WEBP ekleyin. **`@imgly/background-removal`** (`isnet_quint8`, WASM/ONNX, API anahtarı yok) ile tek tıkla arka planı silip şeffaf PNG olarak indirin. |
| **🎞️ GIF Oynatıcı & Hız Kontrolü** | **`gifuct-js`** ile ayrıştırılan `.gif` dosyalarını `0.25x` – `4.0x` arasında hızlandırıp yavaşlatın, duraklatın (sıfır döngü yükü), döndürün, boyutlandırın ve katman sırasını yönetin. |
| **🕒 Canlı Saat & Açılış Animasyonu** | Araç çubuğunda küçültüldüğünde bile görünür kompakt **`HH:MM`** saat, açılışta kristal kar tanesi animasyonu ve sistem tepsisinden çoklu **Monitör** geçişi. |

---

## 📦 Windows Kurulumu (`.exe`)

Hazır Windows sürümlerini **[Releases](https://github.com/xDarkGamer/SnowScreen/releases/latest)** sayfasından doğrudan indirebilirsiniz:

| Paket | Dosya | Açıklama |
| :--- | :--- | :--- |
| **Kurulum Sihirbazı** | [`SnowScreen-Setup-2.0.2.exe`](https://github.com/xDarkGamer/SnowScreen/releases/latest/download/SnowScreen-Setup-2.0.2.exe) | Standart NSIS kurulum sihirbazı; Masaüstü ve Başlat Menüsü kısayolları oluşturur. |
| **Taşınabilir (Portable)** | [`SnowScreen-Portable-2.0.2.exe`](https://github.com/xDarkGamer/SnowScreen/releases/latest/download/SnowScreen-Portable-2.0.2.exe) | Kurulum gerektirmez; tek dosyaya çift tıklayarak doğrudan çalıştırabilirsiniz. |

> [!NOTE]
> Açık kaynak ve ücretsiz dağıtım nedeniyle `.exe` dosyası dijital kod imzası (EV sertifikası) içermez. İlk açılışta Windows SmartScreen uyarısı görürseniz **Ek bilgi → Yine de çalıştır** adımıyla devam edebilirsiniz. `.exe` dosyaları doğrudan [GitHub Actions](.github/workflows/build-windows.yml) üzerinden derlenir.

---

## ⌨️ Klavye Kısayolları

### Global Kısayollar *(Herhangi bir uygulama odaktayken çalışır)*

| Kısayol | İşlev |
| :--- | :--- |
| `Ctrl + Shift + D` | **Çizim Modu** ↔ **Geçiş Modu (Click-Through)** arasında geçiş |
| `Ctrl + Shift + H` | Tüm SnowScreen overlay'ini (çizimler + araç çubuğu) gizle / göster |
| `Ctrl + Shift + Backspace` | Tuvali temizle *(geri alınabilir — `Ctrl + Z`; `Ctrl+Shift+C` kısayolunu ezmez)* |

### Tuval Kısayolları *(Çizim Modu aktifken)*

| Kısayol | İşlev |
| :--- | :--- |
| `V` / `P` / `H` / `F` / `E` | Seç (`V`), Kalem (`P`), Fosforlu (`H`), Lazer (`F`), Silgi (`E`) |
| `A` / `R` / `O` / `L` | Ok (`A`), Dikdörtgen (`R`), Daire (`O`), Çizgi (`L`) — `Shift` ile düzgün açı/orantı |
| `T` / `N` / `S` / `B` | Metin (`T`), Adım Rozeti (`N`), Spot Işığı (`S`), Tahta Modu (`B`) |
| `[` / `]` veya `Ctrl + Tekerlek` | Fırça kalınlığını azalt / artır |
| `Çift Tık` *(Geçiş Modunda)* | Herhangi bir GIF veya görselin taşıma/boyutlandırma kilidini aç / kapat |
| `Ctrl + V` | Panodaki görseli veya GIF'i doğrudan tuvale yapıştır |
| `Ctrl + S` / `Ctrl + O` | `.snow` projesi kaydet / aç |
| `Ctrl + Shift + C` | Tuvali temizle *(yalnızca SnowScreen odaktayken)* |
| `Ctrl + Z` / `Ctrl + Y` | Geri Al / İleri Al |
| `Delete` / `Backspace` | Seçili öğeyi sil |
| `Esc` | Açık paneli kapat, serbest taşımayı/spot ışığını kapat, seçimi kaldır veya **Geçiş Modu**na dön |

---

## 🎨 Temalar & Sahne Presetleri

- **Temalar:** `Frost`, `Midnight`, `Neon Cyber` (`localStorage` üzerinde kalıcı).
- **Sahne Presetleri:** Araç çubuğundaki şablon butonundan ekran çözünürlüğünüzü (`W×H`) otomatik algılayan **Yılbaşı Gecesi 🎄**, **Kış Harikalar Diyarı ❄️**, **Cyber Streamer HUD ⚡**, **Sakura Baharı 🌸** veya **Sunum & Ders Stüdyosu 🎓** sahnelerini tek tıkla kurup kaldırabilirsiniz.

---

## 🛠️ Geliştirici Kurulumu

Gereksinimler: **Node.js 22+**, **Rust (stable)**

```bash
# 1. Repoyu klonla
git clone https://github.com/xDarkGamer/SnowScreen.git
cd SnowScreen

# 2. Bağımlılıkları kur
npm install

# 3. Geliştirme modunda çalıştır (Vite + Tauri v2)
npm run dev
```

### Derleme ve Test Komutları

```bash
npm run typecheck                              # TypeScript kontrolü
npm run build                                  # Üretim frontend derlemesi (dist/)
cargo test --manifest-path src-tauri/Cargo.toml  # Rust hit-test ve çift-tıklama birim testleri
npm run package:win                            # Windows NSIS Kurulum + Portable (.exe) üret
```

---

## 🤝 Katkıda Bulunma & Lisans

Hata bildirimi veya özellik önerisi için [Issues](https://github.com/xDarkGamer/SnowScreen/issues) bölümünü kullanabilir ya da Pull Request gönderebilirsiniz.

Bu proje **[MIT Lisansı](LICENSE)** ile lisanslanmıştır — tamamen ücretsiz ve açık kaynaktır.