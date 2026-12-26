// Filtreleme, sıralama ve özet hesapları. Ekrana bir şey çizmez.
import type { Item, Title } from './types';

export type Sort = 'rank' | 'recent' | 'mine' | 'cellist' | 'imdb' | 'year' | 'name';
export interface Filter { kind: '' | Title['kind']; genre: string; q: string; sort: Sort }

/** Aramada büyük/küçük harf ve Türkçe karakter farkını yok sayar */
export const fold = (s: string) =>
  s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const byName = (a: Item, b: Item) => a.t.name.localeCompare(b.t.name, 'tr');
const desc = (a?: number | null, b?: number | null) => (b ?? -1) - (a ?? -1);
const sorters: Record<Sort, (a: Item, b: Item) => number> = {
  rank: (a, b) => (a.rank ?? 0) - (b.rank ?? 0),
  recent: (a, b) => (b.e?.ratedAt ?? '').localeCompare(a.e?.ratedAt ?? '') || byName(a, b),
  mine: (a, b) => desc(a.e?.rating, b.e?.rating) || byName(a, b),
  cellist: (a, b) => desc(a.cellist, b.cellist) || (a.rank ?? 0) - (b.rank ?? 0) || byName(a, b),
  imdb: (a, b) => desc(a.t.imdb, b.t.imdb) || desc(a.t.votes, b.t.votes),
  year: (a, b) => b.t.year - a.t.year || byName(a, b),
  name: byName,
};

export function select(all: Item[], f: Filter): Item[] {
  const q = fold(f.q.trim());
  return all
    .filter(({ t }) => (!f.kind || t.kind === f.kind) && (!f.genre || t.genres.includes(f.genre)))
    .filter(({ t }) => !q || fold(`${t.name} ${t.original}`).includes(q))
    .sort(sorters[f.sort]);
}

/** 8.94 → "8,9" ; tam sayılarda ondalık göstermez */
export const score = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 1 });
/** IMDb puanı her zaman tek ondalıklı yazılır */
export const imdbScore = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** "6 film, 4 dizi" */
export function counts(list: { t: Title }[]): string {
  const films = list.filter(({ t }) => t.kind === 'film').length;
  return [films && `${films} film`, list.length - films && `${list.length - films} dizi`].filter(Boolean).join(', ');
}
export function average(list: Item[]): number | null {
  const rated = list.flatMap(({ e }) => (e?.rating != null ? [e.rating] : []));
  return rated.length ? rated.reduce((s, n) => s + n, 0) / rated.length : null;
}
