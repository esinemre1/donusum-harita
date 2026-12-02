# Dönüşüm Harita — Netcad `.DNS` Uydu & TKGM Parsel Sistemi

Netcad `.DNS` / `.DNSS` jeodezik koordinat dönüşüm dosyalarını tarayıcı üzerinden **sürükle-bırak** (veya klasör seçimi) ile yükleyip uydu görüntüsü üzerinde kapsama poligonlarını, ortak kontrol noktalarını (`$NOK`), `$AMAT` dönüşüm matrislerini ve **TKGM MEGSİS** parsel kesişimlerini analiz eden sıfır bağımlılıklı web uygulaması.

## Özellikler

- **Sürükle-Bırak Dosya & Klasör Desteği**: Tekil `.dns` dosyalarını veya alt klasörler içeren tüm dönüşüm arşivinizi tarayıcıya sürükleyip anında haritalandırın (veriler sunucu diskine kaydedilmez, yalnızca oturumunuzda işlenir).
- **Otomatik Datum & Sistem Tespiti**: `ITRF96 / TUREF (GRS80)`, `ED50 (Hayford 1924)`, `Mevzi / İmar` ve `ED50 ↔ ITRF` dönüşümlerini otomatik sınıflandırır (`windows-1254` Türkçe karakter uyumlu).
- **Yüksek Hassasiyetli Jeodezik Motor**: 3° Gauss-Krüger (DOM 27°–45°) ve 6° UTM projeksiyonlarından WGS84'e dönüşüm (Türkiye HGM 7-Parametre, Konya Lokal 3-Parametre, EPSG:1133).
- **TKGM MEGSİS Parsel Eşleştirme**: İl / İlçe / Mahalle / Ada / Parsel sorgusu veya haritadan tıklama ile parselin hangi dönüşüm poligonlarının tam içinde veya sınırında kaldığını hesaplar.
- **KML & GeoJSON Dışa Aktarım** ve **Canlı `$AMAT` Nokta Dönüşüm Testi**.

## Yerel Çalıştırma

```bash
npm start
# Tarayıcıda açın: http://localhost:3456
```

Windows'ta doğrudan `donusum-harita/BASLAT.bat` dosyasına çift tıklayarak da başlatabilirsiniz (üst klasörde `DONUSUMLER/` dizini varsa otomatik taranır).

## Render Üzerinde Yayınlama

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/esinemre1/donusum-harita)

Depoda hazır `render.yaml` (Blueprint) ve `package.json` bulunur:
- **Build Command**: *(boş bırakılabilir veya `npm install`)*
- **Start Command**: `npm start`
