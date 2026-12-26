# Cellist

Kişisel film ve dizi listesi: izlediklerim, puanlarım ve izleyeceklerim. Cellocation ile aynı teknolojiyi (Astro, TypeScript, Tailwind CSS) ve aynı renkleri kullanır.

**Durum:** 1. adım (tasarım). Liste örnek veriyle çalışır, verilen puanlar sayfa yenilenince silinir.

## Bilgisayarda çalıştırmak (Windows, VS Code terminali)

Node.js 22 kurulu olmalı.

```
npm.cmd install
npm.cmd run dev
```

Sonra tarayıcıda http://localhost:4321/cellist adresini aç.

## Klasörler

```
src/data/sample.ts    ← örnek filmler
src/lib/titles.ts     ← filtreleme, sıralama, özet
src/scripts/app.ts    ← tarayıcıda çalışan kod
src/pages/index.astro ← sayfa iskeleti
src/styles/global.css ← renkler ve genel stil
```
