// IMDb'nin "Export" ile verdiği puan dosyasını (CSV) okur.
import type { Title } from './types';

export interface ImdbRow { t: Title; rating: number; ratedAt: string }

const GENRES: Record<string, string> = {
  Action: 'Aksiyon', Adventure: 'Macera', Animation: 'Animasyon', Biography: 'Biyografi', Comedy: 'Komedi', Crime: 'Suç',
  Documentary: 'Belgesel', Drama: 'Dram', Family: 'Aile', Fantasy: 'Fantastik', 'Film-Noir': 'Kara film', History: 'Tarih',
  Horror: 'Korku', Music: 'Müzik', Musical: 'Müzikal', Mystery: 'Gizem', Romance: 'Romantik', 'Sci-Fi': 'Bilim kurgu',
  Sport: 'Spor', Thriller: 'Gerilim', War: 'Savaş', Western: 'Vahşi Batı',
};

/** Tırnak içindeki virgül ve satır sonlarını da doğru ayıran küçük CSV okuyucu */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (src[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/** Film ya da dizi değilse (bölüm, oyun, klip) null */
function kindOf(type: string): Title['kind'] | null {
  const s = type.toLowerCase().replace(/[^a-z]/g, '');
  if (['tvseries', 'tvminiseries'].includes(s)) return 'dizi';
  if (['movie', 'tvmovie', 'video', 'short', 'tvshort', 'tvspecial'].includes(s)) return 'film';
  return null;
}

/** skipped: listeye alınmayan satır sayısı (dizi bölümü, oyun gibi) */
export function readRatings(text: string): { rows: ImdbRow[]; skipped: number } {
  const [head = [], ...lines] = parseCsv(text);
  const col = (name: string) => head.findIndex((h) => h.trim().toLowerCase() === name.toLowerCase());
  const at = {
    id: col('Const'), rating: col('Your Rating'), date: col('Date Rated'), title: col('Title'), original: col('Original Title'),
    type: col('Title Type'), imdb: col('IMDb Rating'), year: col('Year'), genres: col('Genres'), votes: col('Num Votes'),
  };
  if (at.id < 0 || at.rating < 0 || at.title < 0 || at.type < 0)
    throw new Error('Bu dosya IMDb puan listesine benzemiyor. Puanların sayfasındaki Export ile inen .csv dosyasını seç.');
  const rows = new Map<string, ImdbRow>();
  let skipped = 0;
  for (const l of lines) {
    if (l.length < 2) continue;
    const get = (i: number) => (l[i] ?? '').trim();
    const id = get(at.id);
    const kind = kindOf(get(at.type));
    const rating = Number(get(at.rating));
    if (!/^tt\d{7,10}$/.test(id) || !kind || !Number.isInteger(rating) || rating < 1 || rating > 10) { skipped++; continue; }
    const name = get(at.title);
    const original = get(at.original);
    const date = get(at.date);
    rows.set(id, {
      rating,
      ratedAt: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '',
      t: {
        id, name, original: original === name ? '' : original, kind, year: Number(get(at.year)) || 0,
        genres: get(at.genres).split(',').map((g) => GENRES[g.trim()]).filter(Boolean),
        imdb: Number(get(at.imdb)) || null, votes: Number(get(at.votes)) || null, poster: '',
      },
    });
  }
  return { rows: [...rows.values()], skipped };
}
