<div align="center">

<img src="assets/banner.svg" alt="SnowScreen Banner" width="100%" />

<br />
<br />

[![Windows Build](https://github.com/xDarkGamer/SnowScreen/actions/workflows/build-windows.yml/badge.svg)](https://github.com/xDarkGamer/SnowScreen/actions/workflows/build-windows.yml)
[![Latest Release](https://img.shields.io/github/v/release/xDarkGamer/SnowScreen?color=0ea5e9&label=S%C3%BCr%C3%BCm&style=flat)](https://github.com/xDarkGamer/SnowScreen/releases/latest)
[![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20Cross--Platform-0284c7?logo=windows&logoColor=white)](https://github.com/xDarkGamer/SnowScreen/releases/latest)
[![License: MIT](https://img.shields.io/badge/Lisans-MIT-22c55e.svg)](LICENSE)
[![Electron](https://img.shields.io/badge/Electron-33-47848F?logo=electron&logoColor=white)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=0f172a)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

<p>
  <strong>Tamamen ücretsiz ve %100 yerel (offline) çalışan masaüstü ekran üstü çizim, tek tıkla arka plan silme ve GIF hız kontrol aracı.</strong>
</p>

<p>
  <a href="https://github.com/xDarkGamer/SnowScreen/releases/latest/download/SnowScreen-Setup-1.0.0.exe">
    <img src="https://img.shields.io/badge/%E2%AC%87%EF%B8%8F_Windows_Kurulum_(.exe)-SnowScreen--Setup-0284c7?style=for-the-badge" alt="Windows Kurulum İndir" />
  </a>
  &nbsp;
  <a href="https://github.com/xDarkGamer/SnowScreen/releases/latest/download/SnowScreen-Portable-1.0.0.exe">
    <img src="https://img.shields.io/badge/%E2%9A%A1_Ta%C5%9F%C4%B1nabilir_(.exe)-SnowScreen--Portable-7c3aed?style=for-the-badge" alt="Taşınabilir Sürüm İndir" />
  </a>
</p>

<p>
  <a href="#-windows-kurulumu-exe">Kurulum</a> ·
  <a href="#-%C3%B6ne-%C3%A7%C4%B1kan-%C3%B6zellikler">Özellikler</a> ·
  <a href="#-klavye-k%C4%B1sayollar%C4%B1">Kısayollar</a> ·
  <a href="#-temalar">Temalar</a> ·
  <a href="#-geli%C5%9Ftirici-kurulumu">Geliştirme</a>
</p>

</div>

---

## ✨ Öne Çıkan Özellikler

| Modül | Özellikler |
| :--- | :--- |
| **🪟 Şeffaf Overlay & Click-Through** | Çerçevesiz, şeffaf ve her zaman üstte (`alwaysOnTop`) çalışma. **Geçiş Modu**nda çizimler/PNG'ler/GIF'ler ekranda görünmeye devam ederken tıklamalar arkadaki oyun, tarayıcı veya programlara geçer; yalnızca araç çubuğunun üzerine gelindiğinde tıklamalar otomatik yakalanır. |
| **✏️ Çizim & Vektör Şekiller** | Kalem, yarı saydam Fosforlu Kalem, `destination-out` Silgi, Ok, Dikdörtgen, Daire ve Çizgi araçları. Hazır renk paleti + özel renk seçici, fırça kalınlığı kaydırıcısı ve `Ctrl+Z` / `Ctrl+Y` geçmişi. |
| **🪄 Offline Arka Plan Silme (PNG)** | Dosya seçici, sürükle-bırak veya `Ctrl+V` ile JPG/PNG/WEBP ekleyin. **`@imgly/background-removal`** (yerel WASM/ONNX, API anahtarı yok) ile tek tıkla arka planı silip şeffaf PNG olarak kullanın veya doğrudan bilgisayara indirin. |
| **🎞️ GIF Oynatıcı & Hız Kontrolü** | **`gifuct-js`** ile kare bazlı ayrıştırılan `.gif` dosyalarını `requestAnimationFrame` üzerinde oynatın; **`0.25x` – `4.0x`** arasında anlık hızlandırıp yavaşlatın, duraklatın, döndürün ve boyutlandırın. |
| **💾 Kaydetme & `.snow` Projesi** | Yalnızca tuvali **Şeffaf PNG** olarak kaydedin, `desktopCapturer` ile **Masaüstü + SnowScreen Tam Ekran Görüntüsü** alın ya da tüm çizimleri, görselleri, GIF hızlarını ve katmanları **`.snow`** dosyası olarak kaydedip geri yükleyin. |
| **🎨 3 Tema + Kar Yağışı Efekti** | `localStorage` üzerinde kalıcı **Frost**, **Midnight** ve **Neon Cyber** temaları, küçültülebilir sürüklenebilir araç çubuğu, sistem tepsisi menüsü ve kar tanesi butonuyla açılıp kapanan hafif kar yağışı efekti. |

---

## 📦 Windows Kurulumu (`.exe`)

Hazır Windows sürümlerini **[Releases](https://github.com/xDarkGamer/SnowScreen/releases/latest)** sayfasından doğrudan indirebilirsiniz:

| Paket | Dosya | Açıklama |
| :--- | :--- | :--- |
| **Kurulum Sihirbazı** | [`SnowScreen-Setup-1.0.0.exe`](https://github.com/xDarkGamer/SnowScreen/releases/latest/download/SnowScreen-Setup-1.0.0.exe) | Standart kurulum sihirbazı; Masaüstü ve Başlat Menüsü kısayolları oluşturur. |
| **Taşınabilir (Portable)** | [`SnowScreen-Portable-1.0.0.exe`](https://github.com/xDarkGamer/SnowScreen/releases/latest/download/SnowScreen-Portable-1.0.0.exe) | Kurulum gerektirmez; tek dosyaya çift tıklayarak doğrudan çalıştırabilirsiniz. |

> [!NOTE]
> Açık kaynak ve ücretsiz dağıtım nedeniyle `.exe` dosyası dijital kod imzası (EV sertifikası) içermez. İlk açılışta Windows SmartScreen uyarısı görürseniz **Ek bilgi → Yine de çalıştır** adımıyla devam edebilirsiniz. Tüm kaynak kodu bu repoda açıktır ve `.exe` dosyaları doğrudan [GitHub Actions](.github/workflows/build-windows.yml) üzerinden derlenir.

---

## ⌨️ Klavye Kısayolları

### Global Kısayollar *(Herhangi bir uygulama odaktayken çalışır)*

| Kısayol | İşlev |
| :--- | :--- |
| `Ctrl + Shift + D` | **Çizim Modu** ↔ **Geçiş Modu (Click-Through)** arasında geçiş |
| `Ctrl + Shift + H` | Tüm SnowScreen overlay'ini (çizimler + araç çubuğu) gizle / göster |
| `Ctrl + Shift + C` | Tuvali temizle *(geri alınabilir — `Ctrl + Z`)* |

### Tuval Kısayolları *(Çizim Modu aktifken)*

| Kısayol | İşlev |
| :--- | :--- |
| `V` / `P` / `H` / `E` | Seç (`V`), Kalem (`P`), Fosforlu (`H`), Silgi (`E`) |
| `Ctrl + V` | Panodaki görseli veya GIF'i doğrudan tuvale yapıştır |
| `Ctrl + Z` / `Ctrl + Y` | Geri Al / İleri Al |
| `Delete` / `Backspace` | Seçili görseli, GIF'i veya şekli sil |
| `Esc` | Seçimi kaldır |

---

## 🎨 Temalar

Araç çubuğundaki palet ikonundan anında tema değiştirebilirsiniz (seçim `localStorage` içinde saklanır):

| Tema | Görünüm |
| :--- | :--- |
| **Frost** *(Varsayılan)* | Buzlu cam (`backdrop-filter: blur`), kar beyazı yüzeyler ve buz mavisi vurgular |
| **Midnight** | Minimalist koyu arduvaz zemin ve yumuşak mavi vurgular |
| **Neon Cyber** | Koyu zemin üzerinde canlı mor & camgöbeği neon kenarlıklar ve parlama |

---

## 🛠️ Teknoloji Yığını & Proje Mimarisi

- **Masaüstü & Arayüz:** Electron 33, Vite 6, React 18, TypeScript 5, Tailwind CSS, `lucide-react`
- **Tuval Motoru:** `konva` & `react-konva`
- **Yerel Yapay Zeka (Arka Plan Silme):** `@imgly/background-removal` (WASM / ONNX)
- **GIF Ayrıştırma & Oynatma:** `gifuct-js`

```text
SnowScreen/
├── electron/                  # Electron ana süreç (contextIsolation: true, sandbox: true)
│   ├── main.ts                # Şeffaf overlay, click-through, kısayollar, tray, snowscreen:// protokolü
│   ├── preload.ts             # Güvenli contextBridge (window.snowAPI)
│   └── trayIcon.ts            # Programatik PNG kar tanesi sistem tepsisi ikonu
├── src/
│   ├── components/            # SnowCanvas, GifKonvaImage, FloatingToolbar, MediaContextMenu, SnowfallOverlay
│   ├── store/                 # useSnowStore (undo/redo geçmişi, katmanlar, temalar, bildirimler)
│   ├── utils/                 # gifDecoder, bgRemoval, exportUtils (.png / tam ekran / .snow)
│   ├── styles/                # Frost, Midnight, Neon Cyber CSS değişken temaları
│   └── types/                 # Canvas, proje ve Electron IPC TypeScript tanımları
├── scripts/                   # esbuild Electron derleyicisi ve Windows ikon üreticisi
└── .github/workflows/         # Windows .exe otomatik derleme ve Release iş akışı
```

---

## 💻 Geliştirici Kurulumu

Gereksinimler: **Node.js 20+**

```bash
# 1. Repoyu klonla
git clone https://github.com/xDarkGamer/SnowScreen.git
cd SnowScreen

# 2. Bağımlılıkları kur
npm install

# 3. Geliştirme modunda çalıştır (Vite + Electron)
npm run dev
```

### Derleme ve `.exe` Paketleme Komutları

```bash
npm run typecheck    # Renderer + Electron TypeScript kontrolü
npm run build        # Üretim derlemesi (dist/ + dist-electron/)
npm run start        # Derlenmiş Electron uygulamasını çalıştır
npm run package:win  # Windows Kurulum (.exe) ve Taşınabilir (.exe) üret
```

---

## 🤝 Katkıda Bulunma & Lisans

Hata bildirimi veya özellik önerisi için [Issues](https://github.com/xDarkGamer/SnowScreen/issues) bölümünü kullanabilir ya da Pull Request gönderebilirsiniz.

Bu proje **[MIT Lisansı](LICENSE)** ile lisanslanmıştır — tamamen ücretsiz ve açık kaynaktır.