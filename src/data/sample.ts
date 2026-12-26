// ÖRNEK VERİ: veritabanı bağlı değilken site bununla açılır. Puanlar, tarihler, notlar ve "Deniz" uydurmadır.
// "art" ise örnek değil: gerçek afişi olmayan bu yapımlar için çizilmiş afişler.
import type { Entry, Member, Title } from '../lib/types';

/** Çizilmiş afiş: zemin, şekil rengi ve şekil (SVG, 200x300) */
export interface Art { bg: string; fg: string; svg: string }

export const art = new Map<string, Art>();
export const titles: Title[] = [];
export const entries: Entry[] = [];
export const notes = new Map<string, string>();
export const members: Member[] = [
  { userId: 'celil', name: 'Celil', isAdmin: true },
  { userId: 'deniz', name: 'Deniz', isAdmin: false },
];

/** İzlenecek */
function n(id: string, name: string, original: string, kind: Title['kind'], year: number, genres: string[], imdb: number, bg: string, fg: string, svg: string) {
  titles.push({ id, name, original, kind, year, genres, imdb, votes: null, poster: '' });
  art.set(id, { bg, fg, svg });
  entries.push({ userId: 'celil', titleId: id, status: 'izlenecek', rating: null, ratedAt: '' });
}
/** İzlenmiş */
function w(id: string, name: string, original: string, kind: Title['kind'], year: number, genres: string[], imdb: number,
  rating: number, ratedAt: string, note: string, bg: string, fg: string, svg: string) {
  n(id, name, original, kind, year, genres, imdb, bg, fg, svg);
  Object.assign(entries.at(-1)!, { status: 'izlendi', rating, ratedAt });
  if (note) notes.set(id, note);
}

w('tt0816692', 'Yıldızlararası', 'Interstellar', 'film', 2014, ['Bilim kurgu', 'Dram'], 8.7, 10, '2026-12-20', 'Kütüphane sahnesi ve müzik. Sinemada izlenmeli.', '#10182a', '#e9c27a',
  '<circle cx="100" cy="112" r="40" fill="#05070c"/><ellipse cx="100" cy="112" rx="88" ry="11" fill="none" stroke="currentColor" stroke-width="5"/><path d="M52 112a48 48 0 0 1 96 0" fill="none" stroke="currentColor" stroke-width="5"/>');
w('tt0068646', 'Baba', 'The Godfather', 'film', 1972, ['Suç', 'Dram'], 9.2, 10, '2026-12-14', '', '#17120f', '#c9432f',
  '<path d="M0 40h200M60 40v78M100 40v58M140 40v78" stroke="#e8dfd0" stroke-width="2"/><circle cx="100" cy="124" r="26" fill="currentColor"/><path d="M100 98c-14 8-20 18-20 28 12-2 22-10 20-28Z" fill="#8f2a1d"/>');
w('tt0903747', 'Breaking Bad', '', 'dizi', 2008, ['Suç', 'Dram'], 9.5, 10, '2026-11-30', 'Son sezon kusursuz.', '#20402c', '#e6d04a',
  '<path d="M84 40h32v44l40 78a10 10 0 0 1-9 15H53a10 10 0 0 1-9-15l40-78Z" fill="none" stroke="#dfeee2" stroke-width="5"/><path d="M66 128h68l19 38a6 6 0 0 1-5 8H52a6 6 0 0 1-5-8Z" fill="currentColor"/>');
w('tt6751668', 'Parazit', 'Gisaengchung', 'film', 2019, ['Gerilim', 'Dram'], 8.5, 9, '2026-11-16', '', '#d9dccb', '#1f3b2d',
  '<path d="M20 60h160v50H20Z" fill="currentColor"/><path d="M40 110v18h24v18h24v18h24v18h24" fill="none" stroke="currentColor" stroke-width="7"/>');
w('tt2582802', 'Whiplash', '', 'film', 2014, ['Müzik', 'Dram'], 8.5, 9, '2026-10-25', 'Final sahnesini tek başına açıp izliyorum.', '#a8321f', '#ffe3b0',
  '<ellipse cx="100" cy="126" rx="66" ry="22" fill="none" stroke="currentColor" stroke-width="5"/><path d="M34 126v34c0 12 30 22 66 22s66-10 66-22v-34" fill="none" stroke="currentColor" stroke-width="5"/><path d="M38 44l72 76M166 40l-52 80" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>');
w('tt5753856', 'Dark', '', 'dizi', 2017, ['Bilim kurgu', 'Gizem'], 8.7, 9, '2026-10-11', '', '#0f2326', '#d8c25a',
  '<g fill="none" stroke="currentColor" stroke-width="5"><circle cx="100" cy="88" r="34"/><circle cx="78" cy="126" r="34"/><circle cx="122" cy="126" r="34"/></g>');
w('tt7366338', 'Çernobil', 'Chernobyl', 'dizi', 2019, ['Tarih', 'Dram'], 9.3, 9, '2026-09-27', '', '#3a4238', '#f0b63c',
  '<path d="M82 176V54h12v122M106 176V54h12v122" fill="#c9cfc4"/><path d="M30 176h140v-44H30Z" fill="#20261f"/><circle cx="100" cy="40" r="17" fill="currentColor"/>');
w('tt1375666', 'Başlangıç', 'Inception', 'film', 2010, ['Bilim kurgu', 'Aksiyon'], 8.8, 8, '2026-09-13', '', '#26405c', '#f2f4f7',
  '<g fill="none" stroke="currentColor" stroke-width="4"><path d="M30 46h140v132H30Z"/><path d="M52 66h96v92H52Z"/><path d="M72 84h56v56H72Z"/></g><path d="M100 98l9 24H91Z" fill="#e2694a"/>');
w('tt2758880', 'Kış Uykusu', '', 'film', 2014, ['Dram'], 8.0, 8, '2026-08-30', '', '#c9d3da', '#54616b',
  '<path d="M0 180l36-86 30 86ZM54 180l44-124 42 124ZM128 180l34-96 38 96Z" fill="currentColor"/><path d="M98 56l-13 37 13-8 13 8Z" fill="#fff"/>');
w('tt0141842', 'The Sopranos', '', 'dizi', 1999, ['Suç', 'Dram'], 9.2, 7, '2026-08-09', 'İlk sezon ağır ilerliyor.', '#e4d9c6', '#9b2d24',
  '<path d="M0 150h200v30H0Z" fill="#2a2522"/><path d="M96 150h8v30h-8Z" fill="#e4d9c6"/><path d="M40 146l14-34h76l24 20 18 4v10Z" fill="currentColor"/><circle cx="66" cy="148" r="13" fill="#2a2522"/><circle cx="146" cy="148" r="13" fill="#2a2522"/>');

n('tt15239678', 'Dune: Çöl Gezegeni Bölüm İki', 'Dune: Part Two', 'film', 2024, ['Bilim kurgu', 'Macera'], 8.4, '#c56a2c', '#ffdfa8',
  '<circle cx="138" cy="66" r="22" fill="currentColor"/><path d="M0 122c50-34 90 24 200-22v90H0Z" fill="#8c3f17"/><path d="M0 152c70-30 120 20 200-12v50H0Z" fill="#5d270d"/>');
n('tt11280740', 'Severance', '', 'dizi', 2022, ['Bilim kurgu', 'Gizem'], 8.6, '#dfe7e6', '#15534f',
  '<circle cx="100" cy="112" r="58" fill="currentColor"/><path d="M96 40h8v144h-8Z" fill="#dfe7e6"/><circle cx="78" cy="112" r="9" fill="#dfe7e6"/><circle cx="122" cy="112" r="9" fill="none" stroke="#dfe7e6" stroke-width="4"/>');
n('tt15398776', 'Oppenheimer', '', 'film', 2023, ['Tarih', 'Dram'], 8.2, '#1a1312', '#f08a34',
  '<g fill="none" stroke="currentColor" stroke-width="4"><ellipse cx="100" cy="112" rx="74" ry="24"/><ellipse cx="100" cy="112" rx="74" ry="24" transform="rotate(60 100 112)"/><ellipse cx="100" cy="112" rx="74" ry="24" transform="rotate(120 100 112)"/></g><circle cx="100" cy="112" r="11" fill="currentColor"/>');
n('tt2788316', 'Shōgun', '', 'dizi', 2024, ['Tarih', 'Macera'], 8.6, '#e8e0d2', '#c0281f',
  '<circle cx="100" cy="96" r="46" fill="currentColor"/><path d="M0 146c25-14 25 14 50 0s25 14 50 0 25 14 50 0 25 14 50 0v44H0Z" fill="#1d2b3a"/>');
n('tt1827487', 'Bir Zamanlar Anadolu\'da', '', 'film', 2011, ['Suç', 'Dram'], 7.8, '#1c2430', '#f0c861',
  '<path d="M0 140c60-30 130-20 200-6v56H0Z" fill="#3c3a2a"/><path d="M118 134l-96-20v34Z" fill="currentColor" opacity=".85"/><path d="M118 126h26v14h-26Z" fill="#0c0f14"/>');
n('tt1856101', 'Blade Runner 2049', '', 'film', 2017, ['Bilim kurgu', 'Gizem'], 8.0, '#d9711f', '#2a1208',
  '<path d="M0 190V96h26v-30h22v44h22V48h26v72h20V74h24v40h20V88h40v102Z" fill="currentColor" opacity=".8"/><circle cx="162" cy="52" r="18" fill="#ffd08a"/>');

const deniz: [string, number | null, string][] = [
  ['tt5753856', 10, '2026-12-18'], ['tt6751668', 9, '2026-12-05'], ['tt11280740', 9, '2026-11-22'], ['tt1375666', 7, '2026-10-30'],
  ['tt2788316', null, ''], ['tt2758880', null, ''], ['tt0903747', null, ''],
];
for (const [titleId, rating, ratedAt] of deniz) entries.push({ userId: 'deniz', titleId, rating, ratedAt, status: rating ? 'izlendi' : 'izlenecek' });
