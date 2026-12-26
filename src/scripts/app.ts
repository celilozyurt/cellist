// Tarayıcıda çalışan kod: liste, filtreler ve film penceresi.
// 1. adım: veriler örnek ve bellekte duruyor. Sayfa yenilenince verilen puanlar silinir.
import { sample } from '../data/sample';
import { imdbScore, score, select, summary, type Filter, type Sort } from '../lib/titles';
import type { Title } from '../lib/types';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const titles: Title[] = sample.map((t) => ({ ...t }));
const f: Filter = { status: 'izlendi', kind: '', genre: '', q: '', sort: 'recent' };
let view: 'grid' | 'rows' = 'grid';

const SORTS: Record<Title['status'], [Sort, string][]> = {
  izlendi: [['recent', 'Son puanlanan'], ['mine', 'Benim puanım'], ['imdb', 'IMDb puanı'], ['year', 'Yapım yılı'], ['name', 'Ad (A-Z)']],
  izlenecek: [['imdb', 'IMDb puanı'], ['year', 'Yapım yılı'], ['name', 'Ad (A-Z)']],
};

/* ---------- Parçalar ---------- */
const poster = (t: Title) =>
  `<span class="poster" style="background:${t.art.bg};color:${t.art.fg}" aria-hidden="true"><svg viewBox="0 0 200 300">${t.art.svg}</svg><b>${esc(t.name)}</b></span>`;
const mine = (t: Title) => (t.mine == null ? '' : `<span class="mine" title="Benim puanım"><span class="sr-only">Benim puanım </span>${score(t.mine)}</span>`);
const imdb = (t: Title) => (t.imdb == null ? '' : `<span class="imdb" title="IMDb puanı"><span class="sr-only">IMDb puanı </span>${imdbScore(t.imdb)}</span>`);
const meta = (t: Title) => `${t.year}, ${t.kind}`;

const card = (t: Title) => `<li><button type="button" class="card" data-id="${t.id}">
  ${poster(t)}
  <span class="mt-3 flex items-center gap-2.5">${mine(t)}${imdb(t)}</span>
  <span class="mt-1.5 block font-display text-[14.5px] leading-snug font-semibold">${esc(t.name)}</span>
  <span class="mt-0.5 block text-[13px] text-mute">${meta(t)}</span>
</button></li>`;

const row = (t: Title) => `<li><button type="button" class="row" data-id="${t.id}">
  ${poster(t)}
  <span class="min-w-0"><span class="block truncate font-display text-[15px] font-semibold">${esc(t.name)}</span>
    <span class="block truncate text-[13px] text-mute">${t.original ? `${esc(t.original)}, ` : ''}${meta(t)}</span></span>
  <span class="text-[13px] text-mute max-md:hidden">${esc(t.genres.join(', '))}</span>
  <span class="flex items-center justify-end gap-3">${imdb(t)}${mine(t)}</span>
</button></li>`;

/* ---------- Liste ---------- */
function draw() {
  const list = select(titles, f);
  $('sum').textContent = list.length ? summary(list) : '';
  $('list').innerHTML = list.length
    ? `<ul class="${view === 'grid' ? 'grid-view' : 'border-t border-line'}">${list.map(view === 'grid' ? card : row).join('')}</ul>`
    : '<p class="py-16 text-center text-mute">Bu filtrelere uyan bir şey yok. Aramayı ya da kategoriyi değiştir.</p>';
}

function openStatus() {
  f.status = location.hash === '#izleyeceklerim' ? 'izlenecek' : 'izlendi';
  document.querySelectorAll<HTMLElement>('[data-status]').forEach((a) =>
    a.dataset.status === f.status ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const sorts = SORTS[f.status];
  if (!sorts.some(([v]) => v === f.sort) || f.status === 'izlendi') f.sort = sorts[0][0];
  $('sort').innerHTML = sorts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  $<HTMLSelectElement>('sort').value = f.sort;
  drawGenres();
  draw();
}

/** Kategori kutusunda sadece açık listede bulunan kategoriler görünür */
function drawGenres() {
  const genres = [...new Set(titles.filter((t) => t.status === f.status).flatMap((t) => t.genres))].sort((a, b) => a.localeCompare(b, 'tr'));
  if (!genres.includes(f.genre)) f.genre = '';
  $('genre').innerHTML = `<option value="">Tüm kategoriler</option>${genres.map((g) => `<option>${esc(g)}</option>`).join('')}`;
  $<HTMLSelectElement>('genre').value = f.genre;
}

/* ---------- Film penceresi ---------- */
const dlg = $<HTMLDialogElement>('dlg');

function openTitle(t: Title) {
  $('dBody').innerHTML = `<div class="grid gap-6 p-5 sm:grid-cols-[220px_minmax(0,1fr)] sm:p-7">
    <div class="max-sm:w-[112px]">${poster(t)}</div>
    <div class="min-w-0">
      <h2 id="dName" class="pr-12 text-[24px] leading-tight">${esc(t.name)}</h2>
      <p class="mt-1.5 text-[14px] text-mute">${t.original ? `${esc(t.original)}, ` : ''}${meta(t)}</p>
      <p class="mt-1 text-[14px] text-mute">${esc(t.genres.join(', '))}</p>
      <p class="mt-4 text-[14px]">${t.imdb == null ? 'IMDb puanı yok' : `${imdb(t)} <span class="text-mute">IMDb</span>`}</p>
      <h3 class="mt-6 mb-2 text-[14px]">Benim puanım</h3>
      <div class="rate" role="group" aria-label="Puan ver">${Array.from({ length: 10 }, (_, i) => `<button type="button" data-rate="${i + 1}">${i + 1}</button>`).join('')}</div>
      <p id="dState" class="mt-2 min-h-5 text-[13px] text-mute" aria-live="polite"></p>
      <label class="mt-4 block"><span class="mb-2 block font-display text-[14px] font-bold">Notum</span>
        <textarea id="dNote" rows="3" class="w-full resize-y rounded-xl border-[1.5px] border-line-2 bg-bg px-3.5 py-2.5 text-[14px] outline-none placeholder:text-mute focus:border-accent" placeholder="Aklında ne kaldı?">${esc(t.note)}</textarea></label>
    </div>
    <button type="button" data-close class="hbtn absolute top-4 right-4" aria-label="Kapat"><svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg></button>
  </div>`;
  const paint = (msg?: string) => {
    dlg.querySelectorAll<HTMLElement>('[data-rate]').forEach((b) => {
      const v = Number(b.dataset.rate);
      b.toggleAttribute('data-on', t.mine != null && v <= t.mine);
      b.setAttribute('aria-pressed', String(v === t.mine));
    });
    $('dState').textContent = msg ?? (t.mine == null
      ? 'Puan verince İzlediklerim listesine geçer.'
      : `${new Date(`${t.ratedAt}T12:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })} tarihinde puanladın.`);
  };
  paint();
  dlg.querySelector('.rate')!.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-rate]');
    if (!b) return;
    const moved = t.status === 'izlenecek';
    t.mine = Number(b.dataset.rate);
    t.ratedAt = new Date().toLocaleDateString('sv-SE'); // YYYY-AA-GG
    t.status = 'izlendi';
    paint(moved ? 'İzlediklerim listesine taşındı.' : undefined);
    drawGenres();
    draw();
  });
  $<HTMLTextAreaElement>('dNote').addEventListener('input', (e) => { t.note = (e.target as HTMLTextAreaElement).value; });
  dlg.showModal();
}
dlg.addEventListener('click', (e) => {
  if (e.target === dlg || (e.target as HTMLElement).closest('[data-close]')) dlg.close();
});
$('list').addEventListener('click', (e) => {
  const id = (e.target as HTMLElement).closest<HTMLElement>('[data-id]')?.dataset.id;
  const t = titles.find((x) => x.id === id);
  if (t) openTitle(t);
});

/* ---------- Filtreler ve tema ---------- */
function segment(id: string, onPick: (v: string) => void) {
  $(id).addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    $(id).querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    onPick(b.dataset.v ?? '');
    draw();
  });
}
segment('kind', (v) => { f.kind = v as Filter['kind']; });
segment('view', (v) => { view = v as typeof view; });
$('q').addEventListener('input', (e) => { f.q = (e.target as HTMLInputElement).value; draw(); });
$('genre').addEventListener('change', (e) => { f.genre = (e.target as HTMLSelectElement).value; draw(); });
$('sort').addEventListener('change', (e) => { f.sort = (e.target as HTMLSelectElement).value as Sort; draw(); });
$('theme').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch { /* gizli pencerede kaydedilemeyebilir */ }
});
addEventListener('hashchange', openStatus);
openStatus();
