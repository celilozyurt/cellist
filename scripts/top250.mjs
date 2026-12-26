// public/data/top250.json ve public/data/ratings.json dosyalarını üretir.
// ratings.json: en az 1000 oy almış film ve dizilerin IMDb puanı (87 = 8,7). Listelerdeki puanlar buradan güncellenir.
//   npm.cmd run top250
// IMDb'nin kişisel kullanım için yayınladığı veri dosyalarını indirir, en iyi 250 film ve 250 diziyi hesaplar.
// TMDB_TOKEN ortam değişkeni varsa Türkçe adları ve afişleri de TMDB'den alır; yoksa eldekiler korunur.
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const RATINGS = new URL('../public/data/ratings.json', import.meta.url);
const OUT = new URL('../public/data/top250.json', import.meta.url);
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
const all = {};
const LISTED = new Set(['movie', 'tvMovie', 'tvSeries', 'tvMiniSeries', 'video', 'short', 'tvShort', 'tvSpecial']);
for await (const line of rows('title.basics.tsv.gz')) {
  const rating = ratings.get(line.slice(0, line.indexOf('\t')));
  if (!rating) continue;
  const [id, type, primary, original, , year, , , genres] = line.split('\t');
  const kind = type === 'movie' ? 'film' : type === 'tvSeries' || type === 'tvMiniSeries' ? 'dizi' : null;
  const [imdb, votes] = rating;
  if (LISTED.has(type)) all[id] = Math.round(imdb * 10);
  // IMDb'nin film listesinde belgeseller yer almaz
  if (!kind || votes < MIN[kind] || (kind === 'film' && genres.includes('Documentary'))) continue;
  lists[kind].push({
    w: weighted(imdb, votes, MIN[kind]), id, name: primary, original: original === primary ? '' : original, kind,
    year: Number(year) || 0, genres: genres.split(',').map((g) => GENRES[g]).filter(Boolean), imdb, votes, poster: '',
  });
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

const token = process.env.TMDB_TOKEN;
if (token) {
  const todo = [...lists.film, ...lists.dizi].filter((t) => !t.poster);
  const one = async (t) => {
    const r = await fetch(`https://api.themoviedb.org/3/find/${t.id}?external_source=imdb_id&language=tr-TR`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error(`TMDB ${r.status}`);
    const d = await r.json();
    const m = t.kind === 'film' ? d.movie_results[0] : d.tv_results[0];
    if (!m) return;
    const english = t.name;
    const found = m.title || m.name;
    // Türkçesi yoksa TMDB asıl dildeki adı verir (Japonca, Korece); o zaman IMDb'deki ad kalsın
    const foreign = found === (m.original_title ?? m.original_name) && !['tr', 'en'].includes(m.original_language);
    t.name = !found || foreign ? english : found;
    t.original = t.name === english ? t.original : english;
    t.poster = m.poster_path ?? '';
  };
  for (let i = 0; i < todo.length; i += 10) await Promise.all(todo.slice(i, i + 10).map(one));
}

writeFileSync(RATINGS, JSON.stringify(all));
writeFileSync(OUT, JSON.stringify({ date: new Date().toISOString().slice(0, 10), ...lists }));
const posters = [...lists.film, ...lists.dizi].filter((t) => t.poster).length;
console.log(`${lists.film.length} film, ${lists.dizi.length} dizi, ${posters} afiş, ${Object.keys(all).length} puan`);
