# Koftoro

**Koftoro**, kendi sunucunuzda barındırabileceğiniz (self-hosted), Türkçe ve bağışlayıcı felsefeye sahip bir alışkanlık ve rutin takip uygulamasıdır.

- **Yol Arayüzü (Bugün):** Günlük alışkanlıklarınızı kronolojik duraklar halinde takip edin; tek dokunuşla tamamlayın veya adım/miktar sayacını kullanın.
- **Bağışlayıcı Tutarlılık Skoru (-100 ile +100):** Bir günü kaçırmak serinizi sıfırlamaz; skorunuz yumuşak bir şekilde düşer ve bir sonraki gün kolayca toparlarsınız.
- **Azaltma / Sınır Takibi & Tasarruf Sayacı:** Bırakmak veya azaltmak istediğiniz alışkanlıkları yol kenarında takip edin; birim maliyet girerek ne kadar tasarruf ettiğinizi görün.
- **Raporlar, Rozetler & Aşamalar:** 7g / 30g / 90g / Yıl grafikleri, ısı haritaları, 6 aşama (*Niyet → Ustalık*), 12 rozet ve kişisel rekorlar.
- **Meydan Okumalar & Hedefler:** Süreli meydan okumalar ve adım adım takip edilen hedefler.
- **Çevrimdışı Akıllı Koç:** Harici yapay zeka API'si gerektirmeden tamamen sunucunuzda çalışan kural tabanlı Türkçe analiz ve öneriler.
- **Yerel Bildirimler:** Android APK'da `@capacitor/local-notifications`, tarayıcıda Web Notification API + uygulama içi bildirim merkezi.
- **Sıfır Native Derleme Bağımlılığı:** Veritabanı olarak Node.js 22'nin yerleşik `node:sqlite` modülünü kullanır (`better-sqlite3` gerektirmez).

---

## Proje Yapısı

```text
koftoro/
├── client/                  # React + Vite + Tailwind + Capacitor frontend
│   ├── android/             # Capacitor Android projesi (APK derleme)
│   └── capacitor.config.ts  # Capacitor yapılandırması
├── server/                  # Node 22 + Express + TypeScript + node:sqlite backend
│   └── src/engine/          # Zamanlama, skorlama, oyunlaştırma ve koç motoru
├── .github/workflows/
│   └── build-apk.yml        # GitHub Actions ile otomatik APK derleme
├── Dockerfile               # Sunucu Docker imajı (multi-stage node:22-slim)
├── Dockerfile.apk           # Docker içinde Android APK derleyici
├── docker-compose.yml       # Tek komutla kurulum
└── .env.example             # Örnek ortam değişkenleri
```

---

## 1. Docker ile Sunucu Kurulumu (Önerilen)

1. `.env` dosyasını oluşturun ve güçlü bir `JWT_SECRET` belirleyin:

   ```bash
   cp .env.example .env
   ```

   Güçlü rastgele anahtar üretmek için:

   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

2. Tek komutla derleyip başlatın:

   ```bash
   docker compose up -d --build
   ```

3. Sağlık kontrolü:

   ```bash
   curl http://localhost:3000/api/health
   ```

   Tarayıcıdan `http://localhost:3000` adresini açabilirsiniz. SQLite veritabanı `./data/koftoro.sqlite` altında kalıcı olarak saklanır.

---

## 2. Telefondan Bağlanma

### Aynı Wi-Fi Ağında

1. Sunucunun çalıştığı bilgisayarın yerel IP adresini öğrenin:
   - **Windows (PowerShell):** `ipconfig` → `IPv4 Address` (ör. `192.168.1.42`)
   - **Linux / macOS:** `hostname -I` veya `ipconfig getifaddr en0`
2. Güvenlik duvarında `3000` portuna (TCP) yerel ağdan gelen bağlantılara izin verin.
3. Telefonunuzdaki Koftoro uygulamasını açın:
   - **Giriş / Kayıt ekranındaki** (veya **Ayarlar**) **Sunucu Adresi** alanına `http://192.168.1.42:3000` yazın.
   - **Sunucu Bağlantısını Test Et** düğmesine basarak bağlantıyı doğrulayın.
   - Android uygulaması HTTP (`cleartext`) yerel sunuculara doğrudan bağlanabilecek şekilde yapılandırılmıştır.

### Ev Dışından Güvenli Erişim

Ev dışından bağlanmak için `3000` portunu doğrudan internete açmak yerine şunlardan birini tercih edin:

- **Tailscale / WireGuard:** Sunucuya ve telefona özel ağ üzerinden erişim (`http://<tailscale-ip>:3000`).
- **Reverse Proxy + HTTPS (Caddy / Nginx / Cloudflare Tunnel):** `https://koftoro.alanadiniz.com` şeklinde SSL ile yayınlama.

---

## 3. Android APK Derleme Yöntemleri

### Yöntem A: GitHub Actions (Kurulum Gerektirmez — En Kolay)

1. Depoyu GitHub'a gönderin (`main`/`master` dalı veya `v*` etiketi).
2. **Actions → Build Android APK** iş akışını çalıştırın (veya `client/**` değişikliği gönderin).
3. İşlem tamamlandığında **Artifacts** bölümünden **`koftoro-debug-apk`** dosyasını indirip telefonunuza kurun.

### Yöntem B: Docker ile APK Derleme (`Dockerfile.apk`)

Bilgisayarınızda Java veya Android Studio kurulu olmasına gerek yoktur:

**Linux / macOS:**
```bash
docker build -f Dockerfile.apk -t koftoro-apk-builder .
docker run --rm -v "$(pwd)/release:/output" koftoro-apk-builder
```

**Windows (PowerShell):**
```powershell
docker build -f Dockerfile.apk -t koftoro-apk-builder .
docker run --rm -v "${PWD}/release:/output" koftoro-apk-builder
```

APK dosyası `./release/koftoro-debug.apk` konumunda oluşturulur.

### Yöntem C: Yerel Ortam / Android Studio

Gereksinimler: **Node.js 22+**, **JDK**, **Android SDK** (veya Android Studio).

```bash
cd client
npm install
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```

Windows PowerShell'de `npm.cmd` / `npx.cmd` ve `.\gradlew.bat assembleDebug` kullanın. Çıktı:

```text
client/android/app/build/outputs/apk/debug/app-debug.apk
```

> **İpucu (Android Bildirimleri):** Tam zamanlı hatırlatıcılar için telefonda **Ayarlar → Uygulamalar → Koftoro → Bildirimler** ve **Alarmlar & Hatırlatıcılar** izinlerini açık tutun. Bazı cihazlarda pil optimizasyonunu "Kısıtlanmamış" yapmak bildirim gecikmelerini önler.

---

## 4. Yedekleme ve Geri Yükleme

### Uygulama İçi Yedekleme

**Ayarlar → Veri & Yedekleme** bölümünden:

- **JSON Dışa Aktar:** Tüm alışkanlıklarınızı, kayıtlarınızı, molalarınızı, meydan okumalarınızı, hedeflerinizi ve rozetlerinizi indirir.
- **CSV Dışa Aktar:** Elektronik tablo araçlarında (Excel / LibreOffice) incelemek için kayıt geçmişini indirir.
- **JSON İçe Aktar:** Daha önce aldığınız JSON yedeğini hesabınıza geri yükler.

### Sunucu Dosya Yedeği (Docker)

Tüm kullanıcıların verisi `./data/koftoro.sqlite` dosyasındadır. Tutarlı bir yedek için:

```bash
docker compose stop koftoro
cp ./data/koftoro.sqlite "./backup-koftoro-$(date +%Y%m%d).sqlite"
docker compose start koftoro
```

Geri yüklemek için yedeği `./data/koftoro.sqlite` üzerine kopyalayıp konteyneri yeniden başlatın.

---

## 5. Yerel Geliştirme ve Testler

Gereksinim: **Node.js 22+**

```bash
# Bağımlılıkları kur
cd server && npm install
cd ../client && npm install

# Geliştirme sunucuları (ayrı terminallerde)
cd server && npm run dev
cd client && npm run dev

# Sunucu testleri (Vitest)
cd server && npm test

# Üretim derlemesi
cd client && npm run build
cd ../server && npm run build
```

Windows PowerShell 5.1 kullanıyorsanız `npm.cmd` / `npx.cmd` çalıştırın.
