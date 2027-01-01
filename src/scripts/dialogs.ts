// Açılan pencereler: film, liste, ayarlar ve ekleme pencereleri.
import { readRatings, type ImdbRow } from '../lib/imdb-csv';
import * as my from '../lib/lists';
import { fallbacks, rankHits, readNotes, type Line } from '../lib/notes';
import * as store from '../lib/store';
import { counts, score } from '../lib/titles';
import type { Hit } from '../lib/tmdb';
import type { Member, Title } from '../lib/types';
import { cellistLine, esc, imdb, meta, poster } from './parts';

const { state } = store;
const dlg = document.getElementById('dlg') as HTMLDialogElement;
const body = document.getElementById('dBody')!;
const find = <T extends HTMLElement>(sel: string) => body.querySelector<T>(sel)!;
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

const CLOSE = '<button type="button" data-close class="hbtn absolute top-4 right-4 z-10 bg-surface" aria-label="Kapat"><svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg></button>';

/** Pencere kapanırken yazılması gereken not varsa burada durur */
let flush: (() => void) | null = null;
dlg.addEventListener('close', () => { flush?.(); flush = null; });
dlg.addEventListener('click', (e) => {
  if (e.target === dlg || (e.target as HTMLElement).closest('[data-close]')) dlg.close();
});

const show = () => { if (!dlg.open) dlg.showModal(); };

/* ---------- Film penceresi ---------- */
/** next verilirse pencerede sıradaki filme geçen bir düğme çıkar */
export function openTitle(t: Title, owner: Member | undefined, redraw: () => void, next?: () => void) {
  const me = state.me;
  const other = owner && owner.userId !== me?.userId ? store.entryOf(owner.userId, t.id) : undefined;
  body.innerHTML = `<div class="grid gap-6 p-5 sm:grid-cols-[220px_minmax(0,1fr)] sm:p-7">
    <div class="max-sm:w-[112px]">${poster(t)}</div>
    <div class="min-w-0">
      <h2 id="dName" class="pr-12 text-[24px] leading-tight">${esc(t.name)}</h2>
      <p class="mt-1.5 text-[14px] text-mute">${t.original ? `${esc(t.original)}, ` : ''}${meta(t)}</p>
      <p class="mt-1 text-[14px] text-mute">${esc(t.genres.join(', '))}</p>
      <div class="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px]">
        ${t.imdb == null ? 'IMDb puanı yok' : `<a class="text-ink no-underline hover:underline" href="https://www.imdb.com/title/${t.id}/" target="_blank" rel="noopener">${imdb(t)} <span class="text-mute">IMDb</span></a>`}
        ${cellistLine(t)}
        ${other?.rating != null && !owner!.isAdmin ? `<span><b>${score(other.rating)}</b> <span class="text-mute">${esc(owner!.name)}</span></span>` : ''}
      </div>
      ${me ? `<h3 class="mt-6 mb-2 text-[14px]">Benim puanım</h3>
      <div class="rate" role="group" aria-label="Puan ver">${Array.from({ length: 10 }, (_, i) => `<button type="button" data-rate="${i + 1}">${i + 1}</button>`).join('')}</div>
      <p data-state class="mt-2 min-h-5 text-[13px] text-mute" aria-live="polite"></p>
      ${next ? '<button type="button" data-next class="btn mt-2">Sıradakine geç</button>' : ''}
      <label data-notebox class="mt-3 block"><span class="mb-2 block font-display text-[14px] font-bold">Notum</span>
        <textarea rows="3" maxlength="4000" class="box resize-y" placeholder="Aklında ne kaldı?" disabled></textarea></label>
      <div class="mt-4 flex flex-wrap gap-2">
        <button type="button" data-later class="btn">Sıradakilere ekle</button>
        <button type="button" data-remove class="btn">Listemden çıkar</button>
        <button type="button" data-dismiss class="btn" hidden>Öneriyi kaldır</button>
      </div>
      <div data-share></div>` : ''}
    </div>${CLOSE}</div>`;
  show();
  if (!me) return;

  // Geçmeden önce yazılmakta olan not kaydedilir
  if (next) find('[data-next]').addEventListener('click', () => { flush?.(); flush = null; next(); });
  const say = (s: string) => { find('[data-state]').textContent = s; };
  const paint = (msg?: string) => {
    const e = store.entryOf(me.userId, t.id);
    body.querySelectorAll<HTMLElement>('[data-rate]').forEach((b) => {
      const v = Number(b.dataset.rate);
      b.toggleAttribute('data-on', e?.rating != null && v <= e.rating);
      b.setAttribute('aria-pressed', String(v === e?.rating));
    });
    find('[data-later]').hidden = Boolean(e);
    find('[data-remove]').hidden = !e;
    find('[data-notebox]').hidden = !e;
    say(msg ?? (!e ? 'Puan verince Cellist Seçkisi\'ne eklenir.'
      : e.status === 'izlenecek' ? 'Sıradakiler listende. Puan verince Cellist Seçkisi\'ne geçer.'
      : e.ratedAt ? `${new Date(`${e.ratedAt}T12:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })} tarihinde puanladın.` : ''));
  };
  /* Listelere ekleme ve üyelere önerme: her liste ve kişi açılıp kapanan bir düğmedir */
  const chip = (attr: string, id: string, label: string, on: boolean, off = false) =>
    `<button type="button" class="chip" data-${attr}="${esc(id)}" aria-pressed="${on}"${off ? ' disabled' : ''}>${esc(label)}</button>`;
  const paintShare = () => {
    const isRec = my.lists.recs.some((r) => r.to === me.userId && r.titleId === t.id);
    find('[data-dismiss]').hidden = !isRec;
    if (!my.lists.ready) return;
    const people = my.others();
    find('[data-share]').innerHTML = `<h3 class="mt-6 mb-2 text-[14px]">Listeye ekle</h3>
      <div class="flex flex-wrap gap-2">${my.lists.all.map((l) => {
        const on = l.items.some((i) => i.titleId === t.id);
        return chip('list', l.id, l.name, on, on && !my.canRemove(l, t.id));
      }).join('')}<button type="button" class="chip" data-new>Yeni liste</button></div>
      ${people.length ? `<h3 class="mt-5 mb-2 text-[14px]">Üyeye öner</h3>
      <div class="flex flex-wrap gap-2">${people.map((m) => chip('to', m.userId, m.name, my.recommended(m.userId, t.id))).join('')}</div>` : ''}
      <p data-sharestate class="mt-2 min-h-5 text-[13px] text-mute" aria-live="polite"></p>`;
  };
  const share = async (job: () => Promise<unknown>, msg: string) => {
    if (busy) return;
    busy = true;
    try { await job(); paintShare(); redraw(); if (my.lists.ready) find('[data-sharestate]').textContent = msg; }
    catch (e) { say(`Kaydedilemedi: ${message(e)}`); }
    finally { busy = false; }
  };
  find('[data-share]').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    if ('new' in b.dataset) return openList(null, async (l) => {
      if (l) await my.addTo(l, t.id).catch(console.warn);
      redraw();
      openTitle(t, owner, redraw, next);
    });
    const on = b.getAttribute('aria-pressed') === 'true';
    const l = my.lists.all.find((x) => x.id === b.dataset.list);
    if (l) return void share(() => (on ? my.removeFrom(l, t.id) : my.addTo(l, t.id)), `"${l.name}" listesi${on ? 'nden çıkarıldı' : 'ne eklendi'}.`);
    const to = b.dataset.to!;
    void share(() => (on ? my.unrecommend(to, t.id) : my.recommend(to, t.id)), on ? 'Öneri geri alındı.' : `${my.nameOf(to)} bunu "Bana önerilenler" listesinde görecek.`);
  });
  find('[data-dismiss]').addEventListener('click', () => share(() => my.dismiss(t.id), 'Öneri kaldırıldı.'));

  let busy = false;
  const act = async (next: Parameters<typeof store.save>[1], msg?: string) => {
    if (busy) return;
    busy = true;
    try { await store.save(t.id, next); paint(msg); redraw(); }
    catch (e) { say(`Kaydedilemedi: ${message(e)}`); }
    finally { busy = false; }
  };

  find('.rate').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-rate]');
    if (!b) return;
    const was = store.entryOf(me.userId, t.id)?.status;
    void act({ status: 'izlendi', rating: Number(b.dataset.rate), ratedAt: new Date().toLocaleDateString('sv-SE') },
      was === 'izlendi' ? undefined : 'Cellist Seçkisi\'ne eklendi.');
  });
  find('[data-later]').addEventListener('click', () => act({ status: 'izlenecek', rating: null, ratedAt: '' }, 'Sıradakiler listene eklendi.'));
  find('[data-remove]').addEventListener('click', () => {
    note.value = '';
    clearTimeout(timer);
    flush = null;
    void act(null, 'Listenden çıkarıldı.');
  });

  // Not: yazmayı bırakınca ya da pencere kapanınca kaydedilir
  const note = find<HTMLTextAreaElement>('textarea');
  let timer = 0;
  store.loadNote(t.id).then((n) => { note.value = n; note.disabled = false; }, (e) => say(`Not okunamadı: ${message(e)}`));
  note.addEventListener('input', () => {
    const write = () => {
      clearTimeout(timer);
      flush = null;
      store.saveNote(t.id, note.value).then(() => say('Not kaydedildi.'), (e) => say(`Not kaydedilemedi: ${message(e)}`));
    };
    clearTimeout(timer);
    timer = window.setTimeout(write, 900);
    flush = write;
  });
  paint();
  paintShare();
}

/* ---------- Liste açma ve düzenleme penceresi ---------- */
/** l boşsa yeni liste açar. Bitince listeyi, silindiyse null verir. */
export function openList(l: my.List | null, done: (l: my.List | null) => void) {
  const people = my.others();
  body.innerHTML = `<form class="p-5 sm:p-7">
    <h2 id="dName" class="pr-12 text-[24px] leading-tight">${l ? 'Listeyi düzenle' : 'Yeni liste'}</h2>
    <label class="lbl mt-5">Listenin adı<input name="name" maxlength="60" required autocomplete="off" class="box" placeholder="Örneğin: Hafta sonu filmleri" value="${esc(l?.name ?? '')}" /></label>
    ${people.length ? `<fieldset class="mt-5"><legend class="text-[13px] font-semibold">Kimlerle paylaşılsın?</legend>
      <p class="mt-1 text-[13px] text-mute">Kimseyi seçmezsen liste özel kalır. Seçtiklerin listeyi görür ve film ekler.</p>
      <div class="mt-3 flex flex-wrap gap-2">${people.map((m) => `<label class="chip"><input type="checkbox" name="who" value="${esc(m.userId)}" class="sr-only"${l?.people.includes(m.userId) ? ' checked' : ''} />${esc(m.name)}</label>`).join('')}</div></fieldset>` : ''}
    <div class="mt-6 flex flex-wrap gap-2"><button class="btn btn-main">${l ? 'Kaydet' : 'Listeyi aç'}</button>
      ${l ? '<button type="button" data-drop class="btn">Listeyi sil</button>' : ''}</div>
    <p data-state class="mt-3 min-h-5 text-[13px] text-danger" aria-live="polite"></p>
  ${CLOSE}</form>`;
  const form = find<HTMLFormElement>('form');
  const run = async (job: () => Promise<my.List | null>) => {
    form.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try { const r = await job(); dlg.close(); done(r); }
    catch (e) {
      find('[data-state]').textContent = `Kaydedilemedi: ${message(e)}`;
      form.querySelectorAll('button').forEach((b) => { b.disabled = false; });
    }
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const d = new FormData(form);
    const name = String(d.get('name')).trim();
    if (name) void run(() => my.saveList(l, name, d.getAll('who').map(String)));
  });
  if (l) find('[data-drop]').addEventListener('click', () => {
    if (confirm(`"${l.name}" silinsin mi? İçindeki sıralama da silinir, geri gelmez. Filmlere verdiğin puanlar kalır.`)) void run(async () => { await my.dropList(l); return null; });
  });
  show();
}

/* ---------- Ayarlar penceresi ---------- */
export function openSettings(redraw: () => void, posters: () => void) {
  const me = state.me!;
  body.innerHTML = `<div class="p-5 sm:p-7">
    <h2 id="dName" class="pr-12 text-[24px] leading-tight">Ayarlar</h2>
    <h3 class="mt-7 text-[17px]">IMDb'den aktar</h3>
    <p class="mt-1 text-[13px] text-mute">IMDb'de puanların sayfasındaki Export ile indirdiğin .csv dosyasını seç. Aynı film listende varsa puanı IMDb'dekiyle değişir.</p>
    <div class="mt-3 flex flex-wrap items-center gap-3">
      <label class="btn focus-within:border-accent">Dosya seç<input data-csv type="file" accept=".csv,text/csv" class="sr-only" /></label>
      <button type="button" data-import class="btn btn-main" hidden></button>
      <span data-csvstate class="text-[13px] text-mute" aria-live="polite"></span>
    </div>
    ${me.isAdmin ? `<form data-pw class="mt-8 flex flex-wrap items-end gap-2">
      <label class="lbl min-w-[220px] flex-1">Yeni şifrem<input name="pw" type="password" minlength="8" required autocomplete="new-password" class="box" /></label>
      <button class="btn">Şifremi değiştir</button>
    </form>` : ''}
    <p data-state class="mt-3 min-h-5 text-[13px] text-mute" aria-live="polite"></p>
  ${CLOSE}</div>`;
  const say = (s: string) => { find('[data-state]').textContent = s; };

  // Önce dosyada ne olduğunu göster, düğmeye basılınca yaz
  const csv = find<HTMLInputElement>('[data-csv]');
  const go = find<HTMLButtonElement>('[data-import]');
  const csvSay = (s: string) => { find('[data-csvstate]').textContent = s; };
  let rows: ImdbRow[] = [];
  csv.addEventListener('change', async () => {
    const file = csv.files?.[0];
    if (!file) return;
    go.hidden = true;
    try {
      const r = readRatings(await file.text());
      rows = r.rows;
      go.hidden = !rows.length;
      go.textContent = `${counts(rows)} aktar`;
      csvSay(!rows.length ? 'Dosyada puanlanmış film ya da dizi yok.' : r.skipped ? `${r.skipped} satır alınmayacak (dizi bölümü, oyun gibi).` : '');
    } catch (e) { csvSay(message(e)); }
    csv.value = '';
  });
  go.addEventListener('click', async () => {
    go.disabled = true;
    csvSay('Aktarılıyor.');
    try { await store.importRatings(rows); go.hidden = true; redraw(); posters(); csvSay(`${counts(rows)} Cellist Seçkisi'ne eklendi.`); }
    catch (e) { csvSay(`Aktarılamadı: ${message(e)}`); }
    go.disabled = false;
  });

  if (me.isAdmin) find<HTMLFormElement>('[data-pw]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement;
    try { await store.changePassword(String(new FormData(form).get('pw'))); form.reset(); say('Şifren değişti.'); }
    catch (err) { say(`Şifre değişmedi: ${message(err)}`); }
  });

  show();
}

/* ---------- Ekleme penceresi ---------- */
const thumb = (path: string) => path
  ? `<span class="poster bg-surface-2" aria-hidden="true"><img src="https://image.tmdb.org/t/p/w92${path}" alt="" loading="lazy" /></span>`
  : '<span class="poster bg-surface-2" aria-hidden="true"></span>';
const about = (h: Hit) => `${h.year ? `${h.year}, ` : ''}${h.kind}`;

/** into verilirse seçilen film doğrudan o listeye eklenir */
export function openAdd(redraw: () => void, into?: my.List) {
  body.innerHTML = `<div class="p-5 sm:p-7">
    <h2 id="dName" class="pr-12 text-[24px] leading-tight">${into ? `${esc(into.name)} listesine ekle` : 'Film ya da dizi ekle'}</h2>
    <input data-find type="text" autocomplete="off" class="field mt-5 w-full" placeholder="Adını yaz" aria-label="Eklenecek filmin ya da dizinin adı" autofocus />
    <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1"><button type="button" data-bulk class="min-h-9 cursor-pointer text-[13px] font-semibold text-accent-ink hover:underline">Not defterinden toplu ekle</button>
      <p data-state class="text-[13px] text-mute" aria-live="polite"></p></div>
    <ul data-hits class="mt-2 max-h-[56dvh] overflow-y-auto"></ul>
  ${CLOSE}</div>`;
  const say = (s: string) => { find('[data-state]').textContent = s; };
  const list = find('[data-hits]');
  const input = find<HTMLInputElement>('[data-find]');
  let hits: Hit[] = [];
  let timer = 0;
  let turn = 0; // eski aramanın geç gelen sonucu yenisinin üstüne yazmasın
  find('[data-bulk]').addEventListener('click', () => openBulk(redraw, into));
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const mine = ++turn;
    const q = input.value.trim();
    if (q.length < 2) { hits = []; list.innerHTML = ''; say(''); return; }
    timer = window.setTimeout(async () => {
      try {
        const found = await store.searchTitles(q);
        if (mine !== turn || !list.isConnected) return;
        hits = found;
        say(found.length ? '' : 'Bu adla bir şey bulunamadı. Orijinal adıyla da deneyebilirsin.');
        list.innerHTML = found.map((h, i) => `<li><button type="button" class="row !grid-cols-[44px_minmax(0,1fr)]" data-hit="${i}">
          ${thumb(h.poster)}
          <span class="min-w-0"><span class="block truncate font-display text-[15px] font-semibold">${esc(h.name)}</span>
            <span class="block text-[13px] text-mute">${about(h)}</span></span></button></li>`).join('');
      } catch (e) { if (mine === turn && list.isConnected) say(message(e)); }
    }, 350);
  });
  list.addEventListener('click', async (e) => {
    const h = hits[Number((e.target as HTMLElement).closest<HTMLElement>('[data-hit]')?.dataset.hit ?? -1)];
    if (!h) return;
    say(into ? 'Ekleniyor.' : 'Açılıyor.');
    try {
      const t = await store.pick(h);
      if (into) { await my.addTo(into, t.id); redraw(); if (list.isConnected) say(`${t.name} eklendi.`); }
      else if (dlg.open && list.isConnected) openTitle(t, undefined, redraw);
    } catch (err) { if (list.isConnected) say(message(err)); }
  });
  show();
}

/* ---------- Not defterinden toplu ekleme ---------- */
const MAX_LINES = 300;
/** Aynı anda en çok n iş yürütür */
async function inTurns<T>(list: T[], n: number, job: (x: T, i: number) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (next < list.length) { const i = next++; await job(list[i], i); } }));
}

function openBulk(redraw: () => void, into?: my.List) {
  body.innerHTML = `<div class="p-5 sm:p-7">
    <h2 id="dName" class="pr-12 text-[24px] leading-tight">Toplu ekle</h2>
    <div data-step1>
      <p class="mt-2 text-[14px] leading-relaxed text-mute">Notundaki filmleri olduğu gibi yapıştır, her satırda bir film olsun. Yanında yıl, numara ya da tire olabilir.</p>
      <textarea data-find rows="9" class="box mt-4 resize-y" placeholder="Inception 2010&#10;Kış Uykusu&#10;Breaking Bad" aria-label="Film ve dizi adları" autofocus></textarea>
      <div class="mt-3 flex flex-wrap items-center gap-2"><button type="button" data-go class="btn btn-main">Filmleri bul</button>
        <label class="btn focus-within:border-accent">.txt dosyası seç<input data-txt type="file" accept=".txt,.md,text/plain" multiple class="sr-only" /></label></div>
    </div>
    <div data-step2 hidden>
      <p class="mt-2 text-[14px] leading-relaxed text-mute">Yanlış bulunan varsa listeden doğrusunu seç ya da işaretini kaldır.</p>
      <ul data-rows class="mt-4 max-h-[48dvh] overflow-y-auto border-t border-line"></ul>
      <div class="mt-4 flex flex-wrap items-center gap-2">
        <label class="sel"><span class="sr-only">Nereye eklensin</span><select data-target>
          <option value="izlenecek">Sıradakiler</option><option value="izlendi">Cellist Seçkisi (puansız)</option>
          ${my.lists.all.map((l) => `<option value="${esc(l.id)}"${l === into ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>
        <button type="button" data-save class="btn btn-main"></button>
        <button type="button" data-back class="btn">Yazıya dön</button></div>
    </div>
    <p data-state class="mt-3 min-h-5 text-[13px] leading-relaxed whitespace-pre-line text-mute" aria-live="polite"></p>
  ${CLOSE}</div>`;
  const say = (s: string) => { find('[data-state]').textContent = s; };
  const text = find<HTMLTextAreaElement>('textarea');
  const rows = find('[data-rows]');
  const save = find<HTMLButtonElement>('[data-save]');
  const go = find<HTMLButtonElement>('[data-go]');
  const alive = () => rows.isConnected && dlg.open;
  const step = (n: 1 | 2) => { find('[data-step1]').hidden = n !== 1; find('[data-step2]').hidden = n !== 2; };
  /** Bulunan satırlar: adaylar ve seçilen aday (-1: eklenmeyecek) */
  let found: { line: Line; hits: Hit[]; pick: number; on: boolean }[] = [];

  const label = () => { const n = found.filter((r) => r.on).length; save.textContent = `${n} tanesini ekle`; save.disabled = !n; };

  find<HTMLInputElement>('[data-txt]').addEventListener('change', async (e) => {
    const files = [...((e.target as HTMLInputElement).files ?? [])];
    const parts = await Promise.all(files.map((x) => x.text()));
    text.value = [text.value.trim(), ...parts].filter(Boolean).join('\n');
  });
  find('[data-back]').addEventListener('click', () => { step(1); say(''); });

  go.addEventListener('click', async () => {
    const lines = readNotes(text.value);
    if (!lines.length) return say('Yazıda film adı bulamadım.');
    if (lines.length > MAX_LINES) return say(`Tek seferde en çok ${MAX_LINES} satır olur, burada ${lines.length} satır var. Yazıyı bölerek ekle.`);
    go.disabled = true;
    const out: { line: Line; hits: Hit[] }[][] = [];
    let n = 0;
    try {
      const look = async (line: Line) => ({ line, hits: rankHits(line, await store.searchTitles(line.q)).slice(0, 6) });
      await inTurns(lines, 6, async (line, i) => {
        if (!alive()) return;
        let r = [await look(line)];
        if (!r[0].hits.length) {
          const more = fallbacks(line);
          const alt = await Promise.all(more.parts.map(look));
          if (alt.some((a) => a.hits.length)) r = more.every ? alt : alt.slice(0, 1);
        }
        out[i] = r;
        say(`Aranıyor: ${++n} / ${lines.length}`);
      });
    } catch (e) { go.disabled = false; if (alive()) say(message(e)); return; }
    go.disabled = false;
    if (!alive()) return;
    const all = out.flat();
    // İki satır aynı filmi bulduysa bir kez göster
    const once = new Map(all.filter((r) => r.hits.length).map((r) => [`${r.hits[0].kind}${r.hits[0].tmdb}`, r]));
    found = [...once.values()].map((r) => ({ ...r, pick: 0, on: true }));
    const lost = all.filter((r) => !r.hits.length).map((r) => r.line.q);
    if (!found.length) return say('Bu adlarla bir şey bulunamadı.');
    rows.innerHTML = found.map((r, i) => `<li class="grid grid-cols-[24px_44px_minmax(0,1fr)] items-center gap-3 border-b border-line py-2.5" data-i="${i}">
      <input type="checkbox" checked class="size-5 accent-accent" aria-label="${esc(r.line.q)} eklensin" />
      <span data-thumb>${thumb(r.hits[0].poster)}</span>
      <span class="min-w-0"><span class="block truncate text-[12.5px] text-mute">${esc(r.line.q)}${r.line.year ? ` ${r.line.year}` : ''}</span>
        <select class="mt-1 w-full min-w-0 cursor-pointer truncate rounded-lg border border-line-2 bg-bg px-2 py-2 text-[14px] font-semibold text-ink" aria-label="${esc(r.line.q)} için bulunanlar">
          ${r.hits.map((h, k) => `<option value="${k}">${esc(h.name)} (${about(h)})</option>`).join('')}</select></span></li>`).join('');
    rows.scrollTop = 0;
    step(2);
    label();
    say(lost.length ? `Bulunamayanlar: ${lost.join(', ')}` : '');
  });
  rows.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement | HTMLSelectElement;
    const li = el.closest<HTMLElement>('[data-i]')!;
    const r = found[Number(li.dataset.i)];
    if (el instanceof HTMLInputElement) r.on = el.checked;
    else { r.pick = Number(el.value); r.on = true; li.querySelector('input')!.checked = true; li.querySelector('[data-thumb]')!.innerHTML = thumb(r.hits[r.pick].poster); }
    label();
  });
  save.addEventListener('click', async () => {
    const target = find<HTMLSelectElement>('[data-target]');
    const list = my.lists.all.find((l) => l.id === target.value);
    const status = target.value as 'izlendi' | 'izlenecek';
    const jobs = found.filter((r) => r.on);
    const lost: string[] = [];
    let added = 0, had = 0, n = 0;
    save.disabled = true;
    await inTurns(jobs, 5, async (r) => {
      try {
        const t = await store.pick(r.hits[r.pick]);
        // Listede olana dokunma: verilmiş puan silinmesin
        if (list ? list.items.some((i) => i.titleId === t.id) : store.entryOf(state.me!.userId, t.id)) had++;
        else {
          if (list) await my.addTo(list, t.id);
          else await store.save(t.id, { status, rating: null, ratedAt: '' });
          added++;
        }
      } catch (e) { console.warn(e); lost.push(r.hits[r.pick].name); }
      if (alive()) say(`Ekleniyor: ${++n} / ${jobs.length}`);
    });
    redraw();
    if (!alive()) return;
    text.value = '';
    step(1);
    say([`${added} film ya da dizi "${list?.name ?? (status === 'izlenecek' ? 'Sıradakiler' : 'Cellist Seçkisi')}" listesine eklendi.`,
      had && `${had} tanesi zaten listendeydi, onlara dokunmadım.`, lost.length && `Eklenemeyenler: ${lost.join(', ')}`].filter(Boolean).join('\n'));
  });
}
