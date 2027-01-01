// TMDB'den afiş ve Türkçe ad. Resim indirilmez, sadece yolu alınır.
import type { Title } from './types';

export class BadKey extends Error {
  constructor() { super('TMDB bu anahtarı kabul etmedi. Tamamını kopyaladığından emin ol.'); }
}

interface Found { title?: string; name?: string; original_title?: string; original_name?: string; original_language: string; poster_path: string | null }

/** Hem uzun "Read Access Token" hem kısa "API Key" çalışır */
async function get<T>(path: string, key: string): Promise<T> {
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
  const d = await get<{ movie_results: Found[]; tv_results: Found[] }>(`find/${t.id}?external_source=imdb_id&language=tr-TR`, key);
  const m = t.kind === 'film' ? d.movie_results[0] ?? d.tv_results[0] : d.tv_results[0] ?? d.movie_results[0];
  if (!m?.poster_path) return null;
  const found = m.title ?? m.name ?? '';
  // Türkçesi yoksa TMDB asıl dildeki adı verir (Japonca, Korece); o zaman IMDb'deki ad kalsın
  const foreign = found === (m.original_title ?? m.original_name) && !['tr', 'en'].includes(m.original_language);
  const name = !found || foreign ? t.name : found;
  return { ...t, name, original: name === t.name ? t.original : t.name, poster: m.poster_path };
}

/* ---------- Arama ---------- */
export interface Hit { tmdb: number; kind: Title['kind']; name: string; /** Asıl dildeki adı */ original: string; year: number; poster: string }

const PATH = /^\/[\w-]+\.(jpg|png)$/;
const GENRES: Record<number, string[]> = {
  28: ['Aksiyon'], 12: ['Macera'], 16: ['Animasyon'], 35: ['Komedi'], 80: ['Suç'], 99: ['Belgesel'], 18: ['Dram'], 10751: ['Aile'],
  14: ['Fantastik'], 36: ['Tarih'], 27: ['Korku'], 10402: ['Müzik'], 9648: ['Gizem'], 10749: ['Romantik'], 878: ['Bilim kurgu'],
  53: ['Gerilim'], 10752: ['Savaş'], 37: ['Vahşi Batı'], 10759: ['Aksiyon', 'Macera'], 10765: ['Bilim kurgu', 'Fantastik'], 10768: ['Savaş'],
};
const yearOf = (d?: string) => Number(d?.slice(0, 4)) || 0;

export async function search(q: string, key: string): Promise<Hit[]> {
  const d = await get<{ results: (Found & { id: number; media_type: string; release_date?: string; first_air_date?: string })[] }>(
    `search/multi?query=${encodeURIComponent(q)}&language=tr-TR&include_adult=false`, key);
  return d.results.filter((r) => r.media_type === 'movie' || r.media_type === 'tv').slice(0, 12).map((r) => ({
    tmdb: r.id, kind: r.media_type === 'movie' ? 'film' : 'dizi', name: r.title ?? r.name ?? '', original: r.original_title ?? r.original_name ?? '',
    year: yearOf(r.release_date ?? r.first_air_date), poster: PATH.test(r.poster_path ?? '') ? r.poster_path! : '',
  }));
}

/** Arama sonucunun tamamını getirir. IMDb'de kaydı yoksa null döner. */
export async function details(h: Hit, key: string): Promise<Title | null> {
  const d = await get<Found & { genres: { id: number }[]; external_ids: { imdb_id: string | null } }>(
    `${h.kind === 'film' ? 'movie' : 'tv'}/${h.tmdb}?language=tr-TR&append_to_response=external_ids`, key);
  const id = d.external_ids.imdb_id ?? '';
  if (!/^tt\d{7,10}$/.test(id)) return null;
  const original = d.original_title ?? d.original_name ?? '';
  return {
    id, name: h.name, original: original === h.name ? '' : original, kind: h.kind, year: h.year,
    genres: [...new Set(d.genres.flatMap((g) => GENRES[g.id] ?? []))], imdb: null, votes: null, poster: h.poster,
  };
}
