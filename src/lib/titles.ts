// Filtreleme, sıralama ve özet hesapları. Ekrana bir şey çizmez.
import type { Title } from './types';

export type Sort = 'recent' | 'mine' | 'imdb' | 'year' | 'name';
export interface Filter { status: Title['status']; kind: '' | Title['kind']; genre: string; q: string; sort: Sort }

/** Aramada büyük/küçük harf ve Türkçe karakter farkını yok sayar */
export const fold = (s: string) =>
  s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const byName = (a: Title, b: Title) => a.name.localeCompare(b.name, 'tr');
const desc = (a: number | null, b: number | null) => (b ?? -1) - (a ?? -1);
const sorters: Record<Sort, (a: Title, b: Title) => number> = {
  recent: (a, b) => b.ratedAt.localeCompare(a.ratedAt) || byName(a, b),
  mine: (a, b) => desc(a.mine, b.mine) || byName(a, b),
  imdb: (a, b) => desc(a.imdb, b.imdb) || byName(a, b),
  year: (a, b) => b.year - a.year || byName(a, b),
  name: byName,
};

export function select(all: Title[], f: Filter): Title[] {
  const q = fold(f.q.trim());
  return all
    .filter((t) => t.status === f.status && (!f.kind || t.kind === f.kind) && (!f.genre || t.genres.includes(f.genre)))
    .filter((t) => !q || fold(`${t.name} ${t.original}`).includes(q))
    .sort(sorters[f.sort]);
}

/** 8.7 → "8,7" ; tam sayılarda ondalık göstermez */
export const score = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 1 });
/** IMDb puanı her zaman tek ondalıklı yazılır */
export const imdbScore = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function summary(list: Title[]): string {
  const films = list.filter((t) => t.kind === 'film').length;
  const parts = [films && `${films} film`, list.length - films && `${list.length - films} dizi`].filter(Boolean);
  const rated = list.filter((t) => t.mine != null);
  const avg = rated.length ? `, puan ortalaman ${score(rated.reduce((s, t) => s + t.mine!, 0) / rated.length)}` : '';
  return parts.join(', ') + avg;
}
