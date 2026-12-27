// Tarayıcıda çalışan kod: bölümler, filtreler, listeler ve giriş ekranı.
import * as store from '../lib/store';
import { average, counts, score, select, type Filter, type Sort } from '../lib/titles';
import type { Item, Member, Status, Title } from '../lib/types';
import { openAdmin } from './admin';
import { openAdd, openSettings, openTitle } from './dialogs';
import { card, esc, poster, row } from './parts';

const { state } = store;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

type Page = 'izlediklerim' | 'izleyeceklerim' | 'top250' | 'listeler' | 'liste' | 'yonetim' | 'giris';
let page: Page = 'izlediklerim';
/** "liste" sayfasında açık olan üye ve listesi */
let member: Member | undefined;
let memberStatus: Status = 'izlendi';
let topKind: Title['kind'] = 'film';
let view: 'grid' | 'rows' = 'grid';
const f: Filter = { kind: '', genre: '', q: '', sort: 'recent' };

const S: Record<Sort, string> = {
  rank: 'IMDb sırası', recent: 'Son puanlanan', mine: 'Benim puanım', cellist: 'Cellist puanı', imdb: 'IMDb puanı', year: 'Yapım yılı', name: 'Ad (A-Z)',
};
const status = (): Status => (page === 'liste' ? memberStatus : page === 'izleyeceklerim' ? 'izlenecek' : 'izlendi');
const owner = () => (page === 'liste' ? member : page === 'top250' ? undefined : state.me ?? store.siteOwner());
const sorts = (): Sort[] =>
  page === 'top250' ? ['rank', 'cellist', 'imdb', 'year', 'name'] : status() === 'izlendi' ? ['recent', 'mine', 'imdb', 'year', 'name'] : ['imdb', 'year', 'name'];

const listOf = (userId: string, s: Status): Item[] =>
  state.entries.filter((e) => e.userId === userId && e.status === s).flatMap((e) => {
    const t = state.titles.get(e.titleId);
    return t ? [{ t, e, cellist: store.cellist(t.id) }] : [];
  });

/** Açık sayfadaki filtrelenmemiş liste */
function items(): Item[] {
  if (page === 'top250')
    return state.top[topKind].map((id, i) => ({ t: state.titles.get(id)!, e: store.entryOf(state.me?.userId, id), cellist: store.cellist(id), rank: i + 1 }));
  const o = owner();
  return o ? listOf(o.userId, status()) : [];
}

/* ---------- Çizim ---------- */
function summary(all: Item[], shown: Item[]): string {
  if (page === 'top250') {
    const seen = all.filter((i) => i.e?.status === 'izlendi').length;
    return `${counts(shown)}.${state.me ? ` Bu listeden ${seen} ${topKind === 'film' ? 'film' : 'dizi'} izledin.` : ''}${store.siteOwner() ? ' Mavi: Cellist puanı, yıldız: IMDb puanı.' : ''}`;
  }
  const avg = average(shown);
  return counts(shown) + (avg == null ? '' : `, puan ortalaması ${score(avg)}`);
}

const EMPTY: Record<string, string> = {
  izlediklerim: 'Henüz izlediğin bir şey yok. Yukarıdaki Ekle düğmesiyle bir film bulup puan ver ya da kişi simgesinden Ayarlar\'a girip IMDb puanlarını aktar.',
  izleyeceklerim: 'Sırada bekleyen bir şey yok. Yukarıdaki Ekle düğmesiyle bir film bulup "Sıradakilere ekle" de.',
  liste: 'Bu liste henüz boş.',
};

function draw() {
  if (page === 'yonetim') return; // formu silmemek için bir kez çizilir
  if (needsLogin()) return; // giriş formu açık, üstüne çizme
  if (page === 'listeler') return drawMembers();
  const all = items();
  const shown = select(all, f);
  $('filters').hidden = all.length === 0;
  $('sum').textContent = shown.length ? summary(all, shown) : '';
  $('list').innerHTML = shown.length
    ? `<ul class="${view === 'grid' ? 'grid-view' : 'border-t border-line'}">${shown.map(view === 'grid' ? card : row).join('')}</ul>`
    : `<p class="mx-auto max-w-[46ch] py-16 text-center text-mute">${all.length ? 'Bu filtrelere uyan bir şey yok. Aramayı ya da kategoriyi değiştir.' : state.me ? EMPTY[page] : EMPTY.liste}</p>`;
}

function drawMembers() {
  if (!state.me) return;
  $('filters').hidden = true;
  $('sum').textContent = '';
  $('list').innerHTML = `<ul class="border-t border-line">${state.members.map((m) => {
    const seen = listOf(m.userId, 'izlendi');
    const later = listOf(m.userId, 'izlenecek');
    const best = select(seen, { kind: '', genre: '', q: '', sort: 'mine' }).slice(0, 5);
    return `<li><a href="#liste/${esc(m.userId)}" class="flex items-center gap-5 border-b border-line py-5 text-ink no-underline transition-colors hover:bg-surface sm:px-4">
      <span class="min-w-0 flex-1"><b class="block font-display text-[18px]">${esc(m.name)}</b>
        <span class="mt-1 block text-[14px] text-mute">İzledi: ${counts(seen) || 'henüz yok'}</span>
        <span class="block text-[14px] text-mute">İzleyecek: ${counts(later) || 'henüz yok'}</span></span>
      <span class="flex gap-1.5 max-sm:hidden">${best.map((i) => `<span class="block w-[58px]">${poster(i.t)}</span>`).join('')}</span>
    </a></li>`;
  }).join('')}</ul>`;
}

function drawLogin(note = '') {
  $('filters').hidden = true;
  $('sum').textContent = '';
  $('list').innerHTML = `<form id="login" class="mx-auto mt-10 grid max-w-[380px] gap-4">
    <h1 class="text-[26px]">Giriş yap</h1>
    <p class="text-[14px] leading-relaxed text-mute">Kendi listeni yapmak ve üyelerin listelerine bakmak için.</p>
    <label class="lbl">Kullanıcı adı<input name="email" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" required class="box" /></label>
    <label class="lbl">Şifre<input name="pass" type="password" autocomplete="current-password" required class="box" /></label>
    <button class="btn btn-main">Giriş yap</button>
    <p id="loginErr" class="min-h-5 text-[13px] text-danger" aria-live="polite">${esc(note)}</p>
  </form>`;
  $<HTMLFormElement>('login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement;
    const d = new FormData(form);
    const btn = form.querySelector('button')!;
    btn.disabled = true;
    try { await store.signIn(String(d.get('email')).trim(), String(d.get('pass'))); ready(); }
    catch (err) { $('loginErr').textContent = loginError(err); btn.disabled = false; }
  });
}
const loginError = (e: unknown) =>
  e instanceof store.NotMember ? 'Bu hesap Cellist üyesi değil. Yöneticinin seni üye yapması gerekiyor.' : e instanceof Error ? e.message : String(e);

/* ---------- Bölüm değiştirme ---------- */
function setFilters() {
  const list = sorts();
  f.sort = list[0];
  $('sort').innerHTML = list.map((v) => `<option value="${v}">${v !== 'mine' ? S[v] : page === 'liste' ? 'Verdiği puan' : state.me ? S.mine : S.cellist}</option>`).join('');
  // Top 250'de film ve dizi ayrı listelerdir, "Tümü" yoktur
  $('kindAll').hidden = page === 'top250';
  f.kind = page === 'top250' ? topKind : '';
  press('kind', f.kind);
  drawGenres();
}
function drawGenres() {
  const genres = [...new Set(items().flatMap((i) => i.t.genres))].sort((a, b) => a.localeCompare(b, 'tr'));
  if (!genres.includes(f.genre)) f.genre = '';
  $('genre').innerHTML = `<option value="">Tüm kategoriler</option>${genres.map((g) => `<option>${esc(g)}</option>`).join('')}`;
  $<HTMLSelectElement>('genre').value = f.genre;
}

/** Girişsiz ziyaretçi yöneticinin listesini ve Top 250'yi görür; gerisi giriş ister */
const needsLogin = () => !state.me && page !== 'top250' && (page === 'giris' || page === 'listeler' || !store.siteOwner());

function route() {
  const [p, id] = location.hash.slice(1).split('/');
  page = (['izleyeceklerim', 'top250', 'listeler', 'liste', 'yonetim', 'giris'] as const).find((x) => x === p) ?? 'izlediklerim';
  if (page === 'liste') {
    const next = state.members.find((m) => m.userId === id);
    if (next !== member) memberStatus = 'izlendi';
    member = next;
    if (!member) page = 'listeler';
  }
  if (page === 'giris' && state.me) { history.replaceState(null, '', '#izlediklerim'); page = 'izlediklerim'; }
  if (page === 'yonetim' && (!state.me?.isAdmin || store.demo)) page = 'izlediklerim';
  $('account').toggleAttribute('data-here', page === 'yonetim');
  const nav = page === 'liste' ? 'listeler' : page;
  document.querySelectorAll<HTMLElement>('[data-page]').forEach((a) => {
    if (a.dataset.page !== nav) return a.removeAttribute('aria-current');
    a.setAttribute('aria-current', 'page');
    a.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  f.q = f.genre = '';
  $<HTMLInputElement>('q').value = '';
  $('memberHead').hidden = page !== 'liste';
  if (page === 'liste')
    $('memberHead').innerHTML = `<h1 class="text-[26px]">${esc(member!.name)}</h1><div class="seg" role="group" aria-label="Liste">
      ${([['izlendi', 'İzledikleri'], ['izlenecek', 'İzleyecekleri']] as const).map(([v, l]) => `<button type="button" data-s="${v}" aria-pressed="${v === memberStatus}">${l}</button>`).join('')}</div>`;
  if (needsLogin()) return drawLogin();
  if (page === 'yonetim') {
    $('filters').hidden = true;
    $('sum').textContent = '';
    void openAdmin($('list'), posters);
    return;
  }
  setFilters();
  draw();
}

/** Eksik afişleri arka planda getirir; ilerlemeyi sayfanın altında gösterir */
function posters() {
  const bar = $('posters');
  store.fillPosters((done, total) => {
    bar.hidden = done >= total;
    bar.textContent = `Afişler geliyor: ${done} / ${total}`;
    draw();
  }).catch((e) => {
    bar.hidden = false;
    bar.textContent = `Afişler alınamadı: ${e instanceof Error ? e.message : e}`;
  });
}

/** Veri hazır: hesap düğmesini göster ve açık bölümü çiz */
function ready() {
  $('accountBox').hidden = $('add').hidden = !state.me || store.demo;
  $('signin').hidden = Boolean(state.me) || store.demo;
  $('listsNav').hidden = !state.me;
  $('admin').hidden = !state.me?.isAdmin || store.demo;
  $('menuName').textContent = state.me?.name ?? '';
  $('menuLogin').textContent = store.showLogin(state.email);
  route();
  posters();
  if (!store.demo) store.refreshRatings().then(() => { if (page !== 'listeler') draw(); }, console.warn);
}

/* ---------- Olaylar ---------- */
function press(id: string, v: string) {
  $(id).querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
}
function segment(id: string, onPick: (v: string) => void) {
  $(id).addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    press(id, b.dataset.v ?? '');
    onPick(b.dataset.v ?? '');
    draw();
  });
}
segment('kind', (v) => {
  f.kind = v as Filter['kind'];
  if (page === 'top250') { topKind = v as Title['kind']; drawGenres(); }
});
segment('view', (v) => { view = v as typeof view; });
$('memberHead').addEventListener('click', (e) => {
  const s = (e.target as HTMLElement).closest<HTMLElement>('[data-s]')?.dataset.s;
  if (s) { memberStatus = s as Status; route(); }
});
$('q').addEventListener('input', (e) => { f.q = (e.target as HTMLInputElement).value; draw(); });
$('genre').addEventListener('change', (e) => { f.genre = (e.target as HTMLSelectElement).value; draw(); });
$('sort').addEventListener('change', (e) => { f.sort = (e.target as HTMLSelectElement).value as Sort; draw(); });
$('list').addEventListener('click', (e) => {
  const t = state.titles.get((e.target as HTMLElement).closest<HTMLElement>('[data-id]')?.dataset.id ?? '');
  if (t) openTitle(t, owner(), () => { drawGenres(); draw(); });
});
const refresh = () => { if (page !== 'listeler' && page !== 'yonetim') drawGenres(); draw(); };
/* Hesap menüsü: dışına tıklayınca, bir satır seçilince ya da Escape ile kapanır */
const menu = (open: boolean) => { $('menu').hidden = !open; $('account').setAttribute('aria-expanded', String(open)); };
document.addEventListener('click', (e) => menu($('account').contains(e.target as Node) && Boolean($('menu').hidden)));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('menu').hidden) { menu(false); $('account').focus(); }
});
$('settings').addEventListener('click', () => openSettings(refresh, posters));
$('logout').addEventListener('click', async () => { await store.signOut(); location.href = location.pathname; });
$('add').addEventListener('click', () => openAdd(refresh));
$('theme').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch { /* gizli pencerede kaydedilemeyebilir */ }
});
addEventListener('hashchange', route);

store.boot().then(ready, (e) => {
  console.error(e);
  ready();
  if (needsLogin()) drawLogin(e instanceof store.NotMember ? loginError(e) : `Liste açılamadı: ${loginError(e)}`);
});
