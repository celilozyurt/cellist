# Cellist

Kişisel film ve dizi listesi: izlediklerim, puanlarım ve izleyeceklerim. Cellocation ile aynı teknolojiyi (Astro, TypeScript, Tailwind CSS) ve aynı renkleri kullanır.

**Durum:** 2. adım. Bölümler: İzlediklerim, İzleyeceklerim, IMDb Top 250 ve İzleme Listeleri. Listeler Supabase'de durur ve giriş ister; Top 250 herkese açıktır.

## Bilgisayarda çalıştırmak (Windows, VS Code terminali)

Node.js 22 kurulu olmalı.

```
npm.cmd install
npm.cmd run dev
```

Sonra tarayıcıda http://localhost:4321/cellist adresini aç.

## Veritabanını kurmak (bir kerelik)

1. Supabase'de Cellocation projesini aç, SQL Editor, New query.
2. `supabase/cellist.sql` dosyasının tamamını yapıştırıp Run'a bas. Cellocation tablolarına dokunmaz; Cellocation yöneticisi burada da yönetici olur.
3. Siteye Cellocation panelindeki e-posta ve şifreyle gir.

Yeni üye: Supabase'de Authentication, Users, Add user ile hesabı aç, sonra sitede sağ üstteki hesap düğmesinden üye yap.

## Top 250 listesini yenilemek

`npm.cmd run top250` IMDb'nin yayınladığı verilerle `public/data/top250.json` dosyasını yeniden üretir. `TMDB_TOKEN` ortam değişkeni varsa afişleri ve Türkçe adları da alır. Anahtarı repoya yazma.

## Klasörler

```
src/data/sample.ts      ← örnek liste (veritabanı bağlı değilken) ve çizilmiş afişler
src/lib/store.ts        ← veriyi okuyan ve yazan kısım (Supabase ya da örnek)
src/lib/titles.ts       ← filtreleme, sıralama, özet
src/scripts/app.ts      ← bölümler, filtreler, giriş ekranı
src/scripts/dialogs.ts  ← film ve hesap pencereleri
src/scripts/parts.ts    ← afiş, kart, satır, rozetler
supabase/cellist.sql    ← tablolar ve güvenlik kuralları
scripts/top250.mjs      ← Top 250 listesini üretir
```
