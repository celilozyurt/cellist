// TMDB'den afiş ve Türkçe ad. Resim indirilmez, sadece yolu alınır.
import type { Title } from './types';

export class BadKey extends Error {
  constructor() { super('TMDB bu anahtarı kabul etmedi. Tamamını kopyaladığından emin ol.'); }
}

interface Found { title?: string; name?: string; original_title?: string; original_name?: string; original_language: string; poster_path: string | null }

/** Hem uzun "Read Access Token" hem kısa "API Key" çalışır */
async function get(path: string, key: string): Promise<{ movie_results: Found[]; tv_results: Found[] }> {
  const url = new URL(`https://api.themoviedb.org/3/${path}`);
  const long = key.length > 40;
  if (!long) url.searchParams.set('api_key', key);
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(url, long ? { headers: { Authorization: `Bearer ${key}` } } : {});
    if (r.ok) return r.json();
    if (r.status === 401) throw new BadKey();
    // Çok hızlı sorunca TMDB "biraz bekle" der
    if (r.status !== 429 || attempt === 4) throw new Error(`TMDB yanıt vermedi (${r.status})`);
    await new Promise((ok) => setTimeout(ok, 1500 * (attempt + 1)));
  }
}

/** TMDB'de bulunursa afişi ve Türkçe adı eklenmiş kopyayı, bulunmazsa null döner */
export async function lookup(t: Title, key: string): Promise<Title | null> {
  const d = await get(`find/${t.id}?external_source=imdb_id&language=tr-TR`, key);
  const m = t.kind === 'film' ? d.movie_results[0] ?? d.tv_results[0] : d.tv_results[0] ?? d.movie_results[0];
  if (!m?.poster_path) return null;
  const found = m.title ?? m.name ?? '';
  // Türkçesi yoksa TMDB asıl dildeki adı verir (Japonca, Korece); o zaman IMDb'deki ad kalsın
  const foreign = found === (m.original_title ?? m.original_name) && !['tr', 'en'].includes(m.original_language);
  const name = !found || foreign ? t.name : found;
  return { ...t, name, original: name === t.name ? t.original : t.name, poster: m.poster_path };
}
