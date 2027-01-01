// Tarayıcıda çalışan kod: bölümler, filtreler, listeler ve giriş ekranı.
import * as my from '../lib/lists';
import * as store from '../lib/store';
import { average, counts, noFilter, score, select, type Filter, type Sort } from '../lib/titles';
import type { Item, Member, Status, Title } from '../lib/types';
import { openAdmin } from './admin';
import { openAdd, openList, openSettings, openTitle } from './dialogs';
import { card, esc, poster, row } from './parts';

const { state } = store;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const PAGES = ['izlediklerim', 'izleyeceklerim', 'top250', 'eniyiler', 'listeler', 'liste', 'ozel', 'onerilen', 'onerdigim', 'yonetim', 'giris'] as const;
type Page = (typeof PAGES)[number];
let page: Page = 'izlediklerim';
/** "liste" sayfasında açık olan üye ve listesi */
let member: Member | undefined;
let memberStatus: Status = 'izlendi';
/** "ozel" sayfasında açık olan liste (üyelerin kendi açtığı listelerden biri) */
let openedList: my.List | undefined;
/** Top 250 ve En İyiler'de film ve dizi ayrı listelerdir */
let topKind: Title['kind'] = 'film';
/** En İyiler binlerce yapım olabilir; ekrana parça parça çizilir */
const STEP = 100;
let limit = STEP;
/** Cellist Seçkisi'nde sadece izlenip puanlanmamış olanlar mı görünsün? */
let onlyUnrated = false;
const unrated = (): Item[] => (state.me ? listOf(state.me.userId, 'izlendi').filter((i) => i.e?.rating == null) : []);
let view: 'grid' | 'rows' = 'grid';
const f: Filter = noFilter('recent');

const S: Record<Sort, string> = {
  rank: 'IMDb sırası', added: 'Son eklenen', votes: 'Oy sayısı', recent: 'Son puanlanan', mine: 'Benim puanım', cellist: 'Cellist puanı', imdb: 'IMDb puanı', year: 'Yapım yılı', name: 'Ad (A-Z)',
};
const status = (): Status => (page === 'liste' ? memberStatus : page === 'izleyeceklerim' ? 'izlenecek' : 'izlendi');
const isTop = () => page === 'top250' || page === 'eniyiler';
const isShared = () => page === 'ozel' || page === 'onerilen' || page === 'onerdigim';
const owner = () => (page === 'liste' ? member : isTop() || isShared() ? undefined : state.me ?? store.siteOwner());
const sorts = (): Sort[] =>
  page === 'eniyiler' ? ['rank', 'imdb', 'votes', 'year', 'name'] : isShared() ? ['added', 'imdb', 'year', 'name']
  : page === 'top250' ? ['rank', 'cellist', 'imdb', 'year', 'name'] : status() === 'izlendi' ? ['recent', 'mine', 'imdb', 'year', 'name'] : ['imdb', 'year', 'name'];

const listOf = (userId: string, s: Status): Item[] =>
  state.entries.filter((e) => e.userId === userId && e.status === s).flatMap((e) => {
    const t = state.titles.get(e.titleId);
    return t ? [{ t, e, cellist: store.cellist(t.id) }] : [];
  });

const topItem = (t: Title, i: number): Item => ({ t, e: store.entryOf(state.me?.userId, t.id), cellist: store.cellist(t.id), rank: i + 1 });

/** Açık sayfadaki filtrelenmemiş liste */
function items(): Item[] {
  if (page === 'ozel') return openedList ? my.itemsOf(openedList) : [];
  if (page === 'onerilen') return my.received();
  if (page === 'onerdigim') return my.sent();
  if (page === 'eniyiler') {
    // Belgesel ve konser kayıtları film sıralamasını doldurmasın; kategori seçilince görünürler
    const list = topKind === 'film' && f.genre !== 'Belgesel' ? store.best.film.filter((t) => !t.genres.includes('Belgesel')) : store.best[topKind];
    return list.map(topItem);
  }
  if (page === 'top250')
    return state.top[topKind].map((id, i) => topItem(state.titles.get(id)!, i));
  const o = owner();
  return o ? listOf(o.userId, status()) : [];
}

/* ---------- Çizim ---------- */
function summary(all: Item[], shown: Item[]): string {
  if (page === 'eniyiler') return `${shown.length.toLocaleString('tr-TR')} ${topKind}. Sıralama IMDb puanına ve oy sayısına göre.`;
  if (isShared()) return counts(shown);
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
  ozel: 'Bu liste henüz boş. Yukarıdaki Film ekle düğmesiyle başla ya da bir filmi açıp bu listeyi seç.',
  onerilen: 'Sana önerilen bir şey yok. Bir üye sana film önerince burada görünür.',
  onerdigim: 'Henüz kimseye film önermedin. Bir filmi açıp Üyeye öner bölümünden kişiyi seç.',
};

function draw() {
  if (page === 'yonetim') return; // formu silmemek için bir kez çizilir
  if (needsLogin()) return; // giriş formu açık, üstüne çizme
  if (page === 'listeler') return drawLists();
  const waiting = page === 'izlediklerim' ? unrated() : [];
  if (!waiting.length) onlyUnrated = false;
  $('unrated').hidden = !waiting.length;
  $('unrated').textContent = `Puan bekleyen ${waiting.length}`;
  $('unrated').setAttribute('aria-pressed', String(onlyUnrated));
  const all = onlyUnrated ? waiting : items();
  let shown = select(all, f);
  // Süzülen listede sıra baştan sayılır: "en iyi Türk yapımları"nın ilki 1. olur
  if (page === 'eniyiler') shown = shown.map((i, n) => ({ ...i, rank: n + 1 }));
  const visible = page === 'eniyiler' ? shown.slice(0, limit) : shown;
  $('more').hidden = visible.length === shown.length;
  $('filters').hidden = all.length === 0;
  $('sum').textContent = shown.length ? summary(all, shown) : '';
  $('list').innerHTML = shown.length
    ? `<ul class="${view === 'grid' ? 'grid-view' : 'border-t border-line'}">${visible.map(view === 'grid' ? card : row).join('')}</ul>`
    : `<p class="mx-auto max-w-[46ch] py-16 text-center text-mute">${all.length ? 'Bu filtrelere uyan bir şey yok. Aramayı ya da filtreleri değiştir.' : state.me ? EMPTY[page] : EMPTY.liste}</p>`;
}

const line = (href: string, name: string, notes: string[], best: Item[]) =>
  `<li><a href="${href}" class="flex items-center gap-5 border-b border-line py-5 text-ink no-underline transition-colors hover:bg-surface sm:px-4">
    <span class="min-w-0 flex-1"><b class="block font-display text-[18px]">${esc(name)}</b>
      ${notes.map((n, i) => `<span class="${i ? '' : 'mt-1 '}block text-[14px] text-mute">${esc(n)}</span>`).join('')}</span>
    <span class="flex gap-1.5 max-sm:hidden">${best.slice(0, 5).map((i) => `<span class="block w-[58px]">${poster(i.t)}</span>`).join('')}</span>
  </a></li>`;

/** İzleme Listeleri: önce açılan listeler ve öneriler, altında üyelerin kendi listeleri */
function drawLists() {
  if (!state.me) return;
  $('filters').hidden = $('more').hidden = true;
  $('sum').textContent = '';
  const recs = my.received();
  const mine = my.lists.all.map((l) => {
    const all = my.itemsOf(l);
    return line(`#ozel/${esc(l.id)}`, l.name, [my.sharing(l), counts(all) || 'Henüz boş'], select(all, noFilter('added')));
  });
  const inbox = recs.length ? [line('#onerilen', 'Bana önerilenler', [counts(recs)], recs)] : [];
  const given = my.sent();
  if (given.length) inbox.push(line('#onerdigim', 'Önerdiklerim', [counts(given)], given));
  const people = state.members.map((m) => {
    const seen = listOf(m.userId, 'izlendi');
    return line(`#liste/${esc(m.userId)}`, m.name, [`İzledi: ${counts(seen) || 'henüz yok'}`, `İzleyecek: ${counts(listOf(m.userId, 'izlenecek')) || 'henüz yok'}`], select(seen, noFilter('mine')));
  });
  const own = !my.lists.ready
    ? (state.me.isAdmin && !store.demo ? '<p class="pb-8 text-[14px] text-mute">Özel ve paylaşımlı listeler için cellist-listeler.sql dosyasını Supabase\'de bir kez çalıştır.</p>' : '')
    : `<div class="mb-4 flex items-center justify-between gap-4"><h1 class="text-[22px]">Listeler</h1><button type="button" data-newlist class="btn">Yeni liste</button></div>
      ${inbox.length + mine.length ? `<ul class="border-t border-line">${inbox.join('')}${mine.join('')}</ul>`
        : '<p class="max-w-[60ch] border-t border-line pt-5 text-[14px] leading-relaxed text-mute">Henüz liste yok. Açtığın listeyi sadece sen görürsün. Kişi eklersen onlar da görür ve film ekler.</p>'}
      <h2 class="mt-12 mb-4 text-[22px]">Üyeler</h2>`;
  $('list').innerHTML = `${own}<ul class="border-t border-line">${people.join('')}</ul>`;
}

/** Önerilip henüz listeye alınmamış filmlerin sayısı, menüde */
function drawBadge() {
  const n = my.waiting();
  $('recBadge').hidden = !n;
  $('recBadge').innerHTML = `${n}<span class="sr-only"> yeni öneri</span>`;
}

function drawLogin(note = '') {
  $('filters').hidden = $('more').hidden = true;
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
  $('sort').innerHTML = list.map((v) => `<option value="${v}">${v === 'rank' && page === 'eniyiler' ? 'En iyiden' : v !== 'mine' ? S[v] : page === 'liste' ? 'Verdiği puan' : state.me ? S.mine : S.cellist}</option>`).join('');
  // Top 250'de film ve dizi ayrı listelerdir, "Tümü" yoktur
  $('kindAll').hidden = isTop();
  f.kind = isTop() ? topKind : '';
  press('kind', f.kind);
  drawGenres();
  document.querySelectorAll<HTMLElement>('[data-best]').forEach((el) => { el.hidden = page !== 'eniyiler'; });
  if (page === 'eniyiler') drawBest();
}
/** En İyiler sayfasının yıl ve ülke seçenekleri */
function drawBest() {
  const now = new Date().getFullYear();
  const all = store.best[topKind];
  const last = Math.max(...all.map((t) => t.year));
  const years = Array.from({ length: last - 1949 }, (_, i) => last - i).filter((y) => y > now - 15);
  const tens = Array.from({ length: Math.floor(now / 10) - 191 }, (_, i) => Math.floor(now / 10) * 10 - i * 10);
  $('years').innerHTML = `<option value="">Tüm yıllar</option><optgroup label="Yıl">${years.map((y) => `<option>${y}</option>`).join('')}</optgroup>
    <optgroup label="Dönem">${tens.map((y) => `<option value="${y}-${y + 9}">${y} - ${y + 9}</option>`).join('')}</optgroup>`;
  const n = new Map<string, number>();
  for (const t of all) for (const c of t.countries ?? []) n.set(c, (n.get(c) ?? 0) + 1);
  const names = new Intl.DisplayNames('tr', { type: 'region', fallback: 'none' });
  const codes = [...n].filter(([c, k]) => k >= 5 && /^[A-Z]{2}$/.test(c) && names.of(c)).sort((a, b) => Number(b[0] === 'TR') - Number(a[0] === 'TR') || b[1] - a[1]).map(([c]) => c);
  // Ülke bilgisi TMDB'den gelir; henüz gelmediyse seçim kutusu hiç görünmez
  $('country').closest('label')!.hidden = !codes.length;
  $('country').innerHTML = `<option value="">Tüm ülkeler</option>${codes.map((c) => `<option value="${c}">${esc(names.of(c)!)}</option>`).join('')}`;
  if (!codes.includes(f.country)) f.country = '';
  $<HTMLSelectElement>('years').value = f.years;
  if ($<HTMLSelectElement>('years').selectedIndex < 0) { f.years = ''; $<HTMLSelectElement>('years').value = ''; }
  $<HTMLSelectElement>('country').value = f.country;
  $<HTMLSelectElement>('min').value = String(f.min);
}
function drawGenres() {
  const genres = [...new Set((page === 'eniyiler' ? store.best[topKind] : items().map((i) => i.t)).flatMap((t) => t.genres))].sort((a, b) => a.localeCompare(b, 'tr'));
  if (!genres.includes(f.genre)) f.genre = '';
  $('genre').innerHTML = `<option value="">Tüm kategoriler</option>${genres.map((g) => `<option>${esc(g)}</option>`).join('')}`;
  $<HTMLSelectElement>('genre').value = f.genre;
}

/** Girişsiz ziyaretçi yöneticinin listesini, Top 250'yi ve En İyiler'i görür; gerisi giriş ister */
const needsLogin = () => !state.me && !isTop() && (page === 'giris' || page === 'listeler' || isShared() || !store.siteOwner());

function route() {
  const [p, id] = location.hash.slice(1).split('/');
  page = PAGES.find((x) => x === p) ?? 'izlediklerim';
  limit = STEP;
  if (page === 'liste') {
    const next = state.members.find((m) => m.userId === id);
    if (next !== member) memberStatus = 'izlendi';
    member = next;
    if (!member) page = 'listeler';
  }
  if (page === 'ozel') {
    openedList = my.lists.all.find((l) => l.id === id);
    if (!openedList && state.me) page = 'listeler';
  }
  if (page === 'giris' && state.me) { history.replaceState(null, '', '#izlediklerim'); page = 'izlediklerim'; }
  if (page === 'yonetim' && (!state.me?.isAdmin || store.demo)) page = 'izlediklerim';
  $('account').toggleAttribute('data-here', page === 'yonetim');
  const nav = page === 'liste' || isShared() ? 'listeler' : page;
  document.querySelectorAll<HTMLElement>('[data-page]').forEach((a) => {
    if (a.dataset.page !== nav) return a.removeAttribute('aria-current');
    a.setAttribute('aria-current', 'page');
    a.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  Object.assign(f, noFilter(f.sort));
  onlyUnrated = false;
  $<HTMLInputElement>('q').value = '';
  $('memberHead').hidden = page !== 'liste' && !(isShared() && state.me);
  if (page === 'liste')
    $('memberHead').innerHTML = `<h1 class="text-[26px]">${esc(member!.name)}</h1><div class="seg" role="group" aria-label="Liste">
      ${([['izlendi', 'İzledikleri'], ['izlenecek', 'İzleyecekleri']] as const).map(([v, l]) => `<button type="button" data-s="${v}" aria-pressed="${v === memberStatus}">${l}</button>`).join('')}</div>`;
  if (page === 'onerilen') $('memberHead').innerHTML = '<h1 class="text-[26px]">Bana önerilenler</h1>';
  if (page === 'onerdigim') $('memberHead').innerHTML = '<h1 class="text-[26px]">Önerdiklerim</h1>';
  if (page === 'ozel' && openedList)
    $('memberHead').innerHTML = `<div class="min-w-0 flex-1"><h1 class="text-[26px] break-words">${esc(openedList.name)}</h1><p class="mt-1 text-[14px] text-mute">${esc(my.sharing(openedList))}</p></div>
      <div class="flex gap-2"><button type="button" data-addhere class="btn btn-main">Film ekle</button>
      <button type="button" data-editlist class="btn">${my.isMine(openedList) ? 'Düzenle' : 'Listeden ayrıl'}</button></div>`;
  if (needsLogin()) return drawLogin();
  if (page === 'eniyiler' && !store.best.film.length) {
    $('filters').hidden = $('more').hidden = true;
    $('list').innerHTML = '';
    $('sum').textContent = 'Liste yükleniyor.';
    store.loadBest().then(() => { if (page === 'eniyiler') route(); }, (e) => { if (page === 'eniyiler') $('sum').textContent = loginError(e); });
    return;
  }
  if (page === 'yonetim') {
    $('filters').hidden = $('more').hidden = true;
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
  my.loadMine().then(() => { drawBadge(); if (page === 'listeler' || isShared() || location.hash.startsWith('#ozel')) route(); }, console.warn);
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
  if (isTop()) { topKind = v as Title['kind']; limit = STEP; drawGenres(); if (page === 'eniyiler') drawBest(); }
});
segment('view', (v) => { view = v as typeof view; });
$('memberHead').addEventListener('click', (e) => {
  const s = (e.target as HTMLElement).closest<HTMLElement>('[data-s]')?.dataset.s;
  if (s) { memberStatus = s as Status; route(); }
  const b = (e.target as HTMLElement).closest('button');
  if (!b || !openedList) return;
  const list = openedList;
  if ('addhere' in b.dataset) openAdd(refresh, list);
  if (!('editlist' in b.dataset)) return;
  if (my.isMine(list)) openList(list, (l) => { if (l) route(); else location.hash = '#listeler'; });
  else if (confirm(`"${list.name}" listesinden ayrılmak istiyor musun?`))
    my.dropList(list).then(() => { location.hash = '#listeler'; }, (err) => alert(loginError(err)));
});
$('more').addEventListener('click', () => { limit += STEP; draw(); });
for (const [id, set] of [['years', (v: string) => { f.years = v; }], ['country', (v: string) => { f.country = v; }], ['min', (v: string) => { f.min = Number(v); }]] as const)
  $(id).addEventListener('change', (e) => { set((e.target as HTMLSelectElement).value); limit = STEP; draw(); });
$('q').addEventListener('input', (e) => { f.q = (e.target as HTMLInputElement).value; limit = STEP; draw(); });
$('genre').addEventListener('change', (e) => { f.genre = (e.target as HTMLSelectElement).value; limit = STEP; draw(); });
$('sort').addEventListener('change', (e) => { f.sort = (e.target as HTMLSelectElement).value as Sort; draw(); });
$('list').addEventListener('click', (e) => {
  const el = e.target as HTMLElement;
  if (el.closest('[data-newlist]')) return openList(null, (l) => { if (l) location.hash = `#ozel/${l.id}`; });
  const id = el.closest<HTMLElement>('[data-id]')?.dataset.id ?? '';
  const t = state.titles.get(id) ?? store.best[topKind].find((x) => x.id === id);
  if (!t) return;
  state.titles.set(id, t); // En İyiler'den açılan film listeye eklenebilsin
  openOne(t);
});
/** Puan bekleyenlerde, puan verdikten sonra sıradakine geçilebilir */
function openOne(t: Title) {
  const queue = onlyUnrated ? select(unrated(), f).map((i) => i.t) : [];
  const next = queue[queue.findIndex((x) => x.id === t.id) + 1] ?? queue.find((x) => x.id !== t.id);
  openTitle(t, owner(), refresh, next && (() => openOne(next)));
}
$('unrated').addEventListener('click', () => { onlyUnrated = !onlyUnrated; draw(); });
const refresh = () => { if (page !== 'listeler' && page !== 'yonetim') drawGenres(); draw(); drawBadge(); };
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
addEventListener('hashchange', () => {
  $<HTMLDialogElement>('dlg').close(); // telefonda geri tuşu açık pencereyi arkada bırakmasın
  route();
  // Başkasının yeni eklediği liste ve önerileri de göster
  if (page === 'listeler') my.loadMine().then(() => { drawBadge(); if (page === 'listeler') draw(); }, console.warn);
});

store.boot().then(ready, (e) => {
  console.error(e);
  ready();
  if (needsLogin()) drawLogin(e instanceof store.NotMember ? loginError(e) : `Liste açılamadı: ${loginError(e)}`);
});
