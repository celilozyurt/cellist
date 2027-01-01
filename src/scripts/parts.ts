// Ekranın tekrar eden parçaları: afiş, puan rozetleri, kart ve satır.
import { art } from '../data/sample';
import { cellist, state } from '../lib/store';
import { imdbScore, score } from '../lib/titles';
import type { Item, Title } from '../lib/types';

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/* Afişi olmayan filmler için zemin ve yazı renkleri; film numarasına göre seçilir, hep aynı kalır */
const PAPER: [string, string][] = [
  ['#1d2b3a', '#e8dfd0'], ['#a8321f', '#ffe3b0'], ['#20402c', '#dfeee2'], ['#e4d9c6', '#7a2a20'],
  ['#26405c', '#f0c861'], ['#d9dccb', '#1f3b2d'], ['#3b2436', '#f2c9b0'], ['#c56a2c', '#2a1208'], ['#c9d3da', '#26323c'], ['#17120f', '#d9a441'],
];

export function poster(t: Title): string {
  if (/^\/[\w-]+\.(jpg|png)$/.test(t.poster))
    return `<span class="poster bg-surface-2" aria-hidden="true"><img src="https://image.tmdb.org/t/p/w342${t.poster}" alt="" loading="lazy" decoding="async" /></span>`;
  const a = art.get(t.id);
  const [bg, fg] = a ? [a.bg, a.fg] : PAPER[Number(t.id.slice(2)) % PAPER.length];
  const y = String(t.year);
  const top = a ? `<svg viewBox="0 0 200 300">${a.svg}</svg>` : `<i>${y.slice(0, 2)}<br />${y.slice(2)}</i>`;
  return `<span class="poster" style="background:${bg};color:${fg}" aria-hidden="true">${top}<b>${esc(t.name)}</b></span>`;
}

const badge = (cls: string, label: string, text: string) => `<span class="${cls}" title="${esc(label)}"><span class="sr-only">${esc(label)} </span>${text}</span>`;
export const imdb = (t: Title) => (t.imdb == null ? '' : badge('imdb', 'IMDb puanı', imdbScore(t.imdb)));
export const meta = (t: Title) => (t.year ? `${t.year}, ${t.kind}` : t.kind);

/** Mavi rozet: Top 250'de Cellist puanı, listelerde listenin sahibinin puanı */
function mine(i: Item): string {
  if (i.rank == null) return i.e?.rating == null ? '' : badge('mine', 'Puan', score(i.e.rating));
  const main = i.cellist == null ? '' : badge('mine', 'Cellist puanı', score(i.cellist));
  return main + (state.me && !state.me.isAdmin && i.e?.rating != null ? badge('own', 'Benim puanım', `Ben ${score(i.e.rating)}`) : '');
}

export const card = (i: Item) => `<li><button type="button" class="card" data-id="${i.t.id}">
  ${poster(i.t)}
  <span class="mt-3 flex min-h-6 items-center gap-2.5">${i.rank ? `<span class="font-display text-[13px] font-bold text-mute tabular-nums">${i.rank}.</span>` : ''}${mine(i)}${imdb(i.t)}</span>
  <span class="mt-1 block font-display text-[14.5px] leading-snug font-semibold">${esc(i.t.name)}</span>
  <span class="mt-0.5 block text-[13px] text-mute">${meta(i.t)}</span>${i.by ? `
  <span class="mt-0.5 block text-[13px] text-accent-ink">${esc(i.by)}</span>` : ''}
</button></li>`;

export const row = (i: Item) => `<li><button type="button" class="row${i.rank ? ' ranked' : ''}" data-id="${i.t.id}">
  ${i.rank ? `<span class="text-right font-display text-[14px] font-bold text-mute tabular-nums">${i.rank}</span>` : ''}
  ${poster(i.t)}
  <span class="min-w-0"><span class="block truncate font-display text-[15px] font-semibold">${esc(i.t.name)}</span>
    <span class="block truncate text-[13px] text-mute">${i.t.original ? `${esc(i.t.original)}, ` : ''}${meta(i.t)}${i.by ? `, <span class="text-accent-ink">${esc(i.by)}</span>` : ''}</span></span>
  <span class="text-[13px] text-mute max-md:hidden">${esc(i.t.genres.join(', '))}</span>
  <span class="flex items-center justify-end gap-3">${imdb(i.t)}<span class="flex min-w-9 justify-end gap-2">${mine(i)}</span></span>
</button></li>`;

export const cellistLine = (t: Title) => {
  const c = cellist(t.id);
  return state.me?.isAdmin || c == null ? '' : `<span class="flex items-center gap-1.5"><span class="mine">${score(c)}</span><span class="text-mute">Cellist</span></span>`;
};
