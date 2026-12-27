# Cellist

Kişisel film ve dizi listesi: izlediklerim, puanlarım ve izleyeceklerim. Cellocation ile aynı teknolojiyi (Astro, TypeScript, Tailwind CSS) ve aynı renkleri kullanır.

Bölümler: Cellist Seçkisi, Sıradakiler, IMDb Top 250 ve İzleme Listeleri. Listeler Supabase'de durur. Linke sahip herkes yöneticinin Seçki ve Sıradakiler listelerini ve Top 250'yi görür; üyelerin listeleri giriş ister, notları sadece yazan görür.

Yayın adresi: https://celilozyurt.github.io/cellist/ (her gönderimde ve haftada bir kendiliğinden yenilenir)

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

Yeni üye: yönetici, kişi simgesindeki Yönetim panelinden kullanıcı adı ve şifreyle açar. Mail gitmez; şifreyi unutan üyeye yönetici yenisini verir.

## Afişler

Yönetici, Yönetim paneline TMDB anahtarını bir kez girer; afişler ve Türkçe adlar arka planda gelir. Anahtar Supabase'de `cl_settings` tablosunda durur, sadece üyeler okuyabilir. Resimler TMDB'den gösterilir, bizde saklanmaz.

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
