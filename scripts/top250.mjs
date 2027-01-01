// public/data/ içindeki top250.json, best.json ve ratings.json dosyalarını üretir.
// best.json: "En İyiler" sayfasındaki yapımlar (IMDb puanı 6 ve üstü), en iyiden başlayarak sıralı.
// ratings.json: en az 1000 oy almış film ve dizilerin IMDb puanı (87 = 8,7). Listelerdeki puanlar buradan güncellenir.
//   npm.cmd run top250
// IMDb'nin kişisel kullanım için yayınladığı veri dosyalarını indirir, en iyi 250 film ve 250 diziyi hesaplar.
// TMDB_KEY ortam değişkeni varsa Türkçe adı, afişi ve yapım ülkesini TMDB'den alır; yoksa eldekiler korunur.
// TMDB'den gelenler .cache/tmdb.json'da saklanır, her yapım bir kez sorulur.
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const RATINGS = new URL('../public/data/ratings.json', import.meta.url);
const OUT = new URL('../public/data/top250.json', import.meta.url);
const BEST = new URL('../public/data/best.json', import.meta.url);
const CACHE = new URL('../.cache/tmdb.json', import.meta.url);
const GENRES = {
  Action: 'Aksiyon', Adventure: 'Macera', Animation: 'Animasyon', Biography: 'Biyografi', Comedy: 'Komedi', Crime: 'Suç',
  Documentary: 'Belgesel', Drama: 'Dram', Family: 'Aile', Fantasy: 'Fantastik', 'Film-Noir': 'Kara film', History: 'Tarih',
  Horror: 'Korku', Music: 'Müzik', Musical: 'Müzikal', Mystery: 'Gizem', Romance: 'Romantik', 'Sci-Fi': 'Bilim kurgu',
  Sport: 'Spor', Thriller: 'Gerilim', War: 'Savaş', Western: 'Vahşi Batı',
};
// IMDb'nin açıkladığı ağırlıklı puan: az oylu yapımlar ortalamaya (7,0) çekilir.
// En az oy sayıları ve ortalama IMDb'nin listesine yaklaşmak için seçildi; sonuç birebir aynı olmayabilir.
const MEAN = 7;
const MIN = { film: 25_000, dizi: 10_000 };
// En İyiler: ülke ya da yıl seçilince az oylu yapımlar da görünsün diye sınırlar daha düşük.
// Yeni yapımlar henüz az oy aldığından son üç yılda 1000 oy yeter.
const THIS_YEAR = new Date().getFullYear();
const BEST_MIN = { votes: 3000, newVotes: 1000, imdb: 6, pull: 10_000 };
const weighted = (r, v, m) => (v * r + m * MEAN) / (v + m);

async function* rows(file) {
  const res = await fetch(`https://datasets.imdbws.com/${file}`);
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  const lines = createInterface({ input: Readable.fromWeb(res.body).pipe(createGunzip()), crlfDelay: Infinity });
  let head = true;
  for await (const line of lines) {
    if (head) { head = false; continue; }
    yield line;
  }
}

const ratings = new Map();
for await (const line of rows('title.ratings.tsv.gz')) {
  const [id, r, v] = line.split('\t');
  if (Number(v) >= 1000) ratings.set(id, [Number(r), Number(v)]);
}
const lists = { film: [], dizi: [] };
const best = { film: [], dizi: [] };
const all = {};
const LISTED = new Set(['movie', 'tvMovie', 'tvSeries', 'tvMiniSeries', 'video', 'short', 'tvShort', 'tvSpecial']);
for await (const line of rows('title.basics.tsv.gz')) {
  const rating = ratings.get(line.slice(0, line.indexOf('\t')));
  if (!rating) continue;
  const [id, type, primary, original, , year, , , genres] = line.split('\t');
  const kind = type === 'movie' ? 'film' : type === 'tvSeries' || type === 'tvMiniSeries' ? 'dizi' : null;
  const [imdb, votes] = rating;
  if (LISTED.has(type)) all[id] = Math.round(imdb * 10);
  if (!kind) continue;
  const t = {
    id, name: primary, original: original === primary ? '' : original, kind,
    year: Number(year) || 0, genres: genres.split(',').map((g) => GENRES[g]).filter(Boolean), imdb, votes, poster: '',
  };
  if (imdb >= BEST_MIN.imdb && votes >= (t.year >= THIS_YEAR - 2 ? BEST_MIN.newVotes : BEST_MIN.votes))
    best[kind].push({ w: weighted(imdb, votes, BEST_MIN.pull), ...t });
  // IMDb'nin film listesinde belgeseller yer almaz
  if (votes < MIN[kind] || (kind === 'film' && genres.includes('Documentary'))) continue;
  lists[kind].push({ w: weighted(imdb, votes, MIN[kind]), ...t });
}
const old = new Map();
if (existsSync(OUT)) {
  const prev = JSON.parse(readFileSync(OUT, 'utf8'));
  for (const t of [...prev.film, ...prev.dizi]) old.set(t.id, t);
}
for (const k of ['film', 'dizi']) {
  lists[k] = lists[k].sort((a, b) => b.w - a.w).slice(0, 250).map(({ w, ...t }) => {
    const p = old.get(t.id);
    return p?.poster ? { ...t, name: p.name, original: p.original, poster: p.poster } : t;
  });
}

for (const k of ['film', 'dizi']) best[k] = best[k].sort((a, b) => b.w - a.w).map(({ w, ...t }) => t);

/* ---------- TMDB: Türkçe ad, afiş, yapım ülkesi ---------- */
/** id → { name, lang, same, poster, countries, at }; TMDB'de yoksa sadece { at } */
const cache = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {};
const key = process.env.TMDB_KEY?.trim();

async function tmdb(path) {
  // Hem uzun "Read Access Token" hem kısa "API Key" çalışır
  const long = key.length > 40;
  const url = `https://api.themoviedb.org/3/${path}${path.includes('?') ? '&' : '?'}language=tr-TR${long ? '' : `&api_key=${key}`}`;
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(url, { headers: long ? { Authorization: `Bearer ${key}` } : {} }).catch(() => ({ status: 503 }));
    if (r.ok) return r.json();
    if (r.status === 404) return null;
    if (r.status === 401 || attempt === 4) throw new Error(`TMDB ${r.status}`);
    await new Promise((ok) => setTimeout(ok, 1500 * (attempt + 1)));
  }
}
async function ask(t) {
  const m = t.kind === 'film' ? await tmdb(`movie/${t.id}`) : (await tmdb(`find/${t.id}?external_source=imdb_id`))?.tv_results[0];
  if (!m) return { at: Date.now() };
  const name = m.title ?? m.name ?? '';
  const countries = m.origin_country?.length ? m.origin_country : (m.production_countries ?? []).slice(0, 1).map((c) => c.iso_3166_1);
  return { name, lang: m.original_language, same: name === (m.original_title ?? m.original_name), poster: m.poster_path ?? '', countries, at: Date.now() };
}

if (key) {
  const MONTH = 30 * 864e5;
  const wanted = [...new Map([...lists.film, ...lists.dizi, ...best.film, ...best.dizi].map((t) => [t.id, t])).values()];
  const todo = wanted.filter((t) => !cache[t.id] || (!cache[t.id].poster && Date.now() - cache[t.id].at > MONTH)).sort((a, b) => b.votes - a.votes);
  // İlk çalışmada binlerce yapım sorulur; süre dolarsa kalanlar bir sonraki çalışmada tamamlanır
  const end = Date.now() + 12 * 60_000;
  let next = 0;
  try {
    await Promise.all(Array.from({ length: 30 }, async () => {
      while (next < todo.length && Date.now() < end) { const t = todo[next++]; cache[t.id] = await ask(t); }
    }));
  } catch (e) { next = todo.length; console.warn(`::warning::TMDB bilgileri tamamlanamadı: ${e.message}`); }
  mkdirSync(new URL('.', CACHE), { recursive: true });
  writeFileSync(CACHE, JSON.stringify(cache));
}
for (const t of [...lists.film, ...lists.dizi, ...best.film, ...best.dizi]) {
  const c = cache[t.id];
  if (!c?.name) continue;
  // Türkçesi yoksa TMDB asıl dildeki adı verir (Japonca, Korece); o zaman IMDb'deki ad kalsın
  if (!(c.same && !['tr', 'en'].includes(c.lang)) && c.name !== t.name) { t.original = t.name; t.name = c.name; }
  if (c.poster) t.poster = c.poster;
  t.countries = c.countries;
}

const names = Object.values(GENRES);
// Dosya küçük kalsın diye alan adları yazılmaz: id, ad, diğer ad, yıl, türler, puan x10, oy, afiş, ülkeler
const pack = (t) => [t.id, t.name, t.original, t.year, t.genres.map((g) => names.indexOf(g)), Math.round(t.imdb * 10), t.votes, t.poster, (t.countries ?? []).join(' ')];
writeFileSync(BEST, JSON.stringify({ genres: names, film: best.film.map(pack), dizi: best.dizi.map(pack) }));
writeFileSync(RATINGS, JSON.stringify(all));
const plain = ({ countries, ...t }) => t;
writeFileSync(OUT, JSON.stringify({ date: new Date().toISOString().slice(0, 10), film: lists.film.map(plain), dizi: lists.dizi.map(plain) }));
const posters = [...lists.film, ...lists.dizi].filter((t) => t.poster).length;
const known = [...best.film, ...best.dizi].filter((t) => t.countries?.length).length;
console.log(`Top 250: ${lists.film.length} film, ${lists.dizi.length} dizi, ${posters} afiş. En iyiler: ${best.film.length} film, ${best.dizi.length} dizi, ${known} tanesinin ülkesi belli. ${Object.keys(all).length} puan`);
