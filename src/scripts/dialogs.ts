// Açılan pencereler: film penceresi ve hesap penceresi.
import { readRatings, type ImdbRow } from '../lib/imdb-csv';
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

const CLOSE = '<button type="button" data-close class="hbtn absolute top-4 right-4" aria-label="Kapat"><svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg></button>';

/** Pencere kapanırken yazılması gereken not varsa burada durur */
let flush: (() => void) | null = null;
dlg.addEventListener('close', () => { flush?.(); flush = null; });
dlg.addEventListener('click', (e) => {
  if (e.target === dlg || (e.target as HTMLElement).closest('[data-close]')) dlg.close();
});

const show = () => { if (!dlg.open) dlg.showModal(); };

/* ---------- Film penceresi ---------- */
export function openTitle(t: Title, owner: Member | undefined, redraw: () => void) {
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
      <label data-notebox class="mt-3 block"><span class="mb-2 block font-display text-[14px] font-bold">Notum</span>
        <textarea rows="3" maxlength="4000" class="box resize-y" placeholder="Aklında ne kaldı?" disabled></textarea></label>
      <div class="mt-4 flex flex-wrap gap-2">
        <button type="button" data-later class="btn">Sıradakilere ekle</button>
        <button type="button" data-remove class="btn">Listemden çıkar</button>
      </div>` : '<p class="mt-6 text-[14px] text-mute">Puan vermek ve listene eklemek için giriş yap.</p>'}
    </div>${CLOSE}</div>`;
  show();
  if (!me) return;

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
}

/* ---------- Hesap penceresi ---------- */
export function openAccount(redraw: () => void, posters: () => void) {
  const me = state.me!;
  body.innerHTML = `<div class="p-5 sm:p-7">
    <h2 id="dName" class="pr-12 text-[24px] leading-tight">${esc(me.name)}</h2>
    <p class="mt-1.5 text-[14px] text-mute">${esc(state.email)}${me.isAdmin ? ', yönetici' : ''}</p>
    <h3 class="mt-7 text-[17px]">IMDb'den aktar</h3>
    <p class="mt-1 text-[13px] text-mute">IMDb'de puanların sayfasındaki Export ile indirdiğin .csv dosyasını seç. Aynı film listende varsa puanı IMDb'dekiyle değişir.</p>
    <div class="mt-3 flex flex-wrap items-center gap-3">
      <label class="btn focus-within:border-accent">Dosya seç<input data-csv type="file" accept=".csv,text/csv" class="sr-only" /></label>
      <button type="button" data-import class="btn btn-main" hidden></button>
      <span data-csvstate class="text-[13px] text-mute" aria-live="polite"></span>
    </div>
    <form data-pw class="mt-8 flex flex-wrap items-end gap-2">
      <label class="lbl min-w-[220px] flex-1">Yeni şifre<input name="pw" type="password" minlength="8" required autocomplete="new-password" class="box" /></label>
      <button class="btn">Şifremi değiştir</button>
    </form>
    ${me.isAdmin ? `<form data-tmdb class="mt-8">
      <h3 class="text-[17px]">Afişler</h3>
      <p class="mt-1 text-[13px] text-mute">TMDB anahtarını bir kez kaydet, afişler ve Türkçe adlar kendiliğinden gelir.</p>
      <div class="mt-3 flex flex-wrap items-end gap-2">
        <label class="lbl min-w-[220px] flex-1">TMDB anahtarı<input name="key" type="password" required autocomplete="off" class="box" /></label>
        <button class="btn">Kaydet</button>
      </div>
      <p data-tmdbstate class="mt-2 min-h-5 text-[13px] text-mute" aria-live="polite"></p>
    </form>
    <h3 class="mt-6 text-[17px]">Üyeler</h3>
    <ul data-members class="mt-2"></ul>
    <form data-add class="mt-4 grid gap-3 sm:grid-cols-2">
      <label class="lbl">E-posta<input name="email" type="email" required autocomplete="off" class="box" /></label>
      <label class="lbl">Sitede görünecek ad<input name="name" maxlength="40" required autocomplete="off" class="box" /></label>
      <label class="lbl">İlk şifresi<input name="pass" type="text" minlength="8" maxlength="72" required autocomplete="off" class="box" /></label>
      <button class="btn btn-main self-end">Üye ekle</button>
    </form>
    <p class="mt-2 text-[13px] text-mute">Bu e-postayı ve şifreyi ona ver. Girdikten sonra şifresini buradan kendisi değiştirebilir.</p>
    <p data-addstate class="mt-2 min-h-5 text-[13px] text-ink" aria-live="polite"></p>` : ''}
    <p data-state class="mt-3 min-h-5 text-[13px] text-mute" aria-live="polite"></p>
    <button type="button" data-out class="btn mt-3">Çıkış yap</button>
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

  find<HTMLFormElement>('[data-pw]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement;
    try { await store.changePassword(String(new FormData(form).get('pw'))); form.reset(); say('Şifren değişti.'); }
    catch (err) { say(`Şifre değişmedi: ${message(err)}`); }
  });
  find('[data-out]').addEventListener('click', async () => { await store.signOut(); location.reload(); });

  if (me.isAdmin) {
    find<HTMLFormElement>('[data-tmdb]').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.currentTarget as HTMLFormElement;
      const tell = (s: string) => { find('[data-tmdbstate]').textContent = s; };
      tell('Anahtar deneniyor.');
      try {
        await store.saveTmdbKey(String(new FormData(form).get('key')).trim());
        form.reset();
        tell('Kaydedildi. Afişler geliyor, pencereyi kapatabilirsin.');
        posters();
      } catch (err) { tell(`Kaydedilemedi: ${message(err)}`); }
    });
    const list = find('[data-members]');
    const draw = () => {
      list.innerHTML = state.members.map((m) => `<li class="flex min-h-12 items-center justify-between border-b border-line text-[14px]">${esc(m.name)}
        ${m.isAdmin ? '<span class="text-[13px] text-mute">Yönetici</span>' : `<button type="button" data-kick="${esc(m.userId)}" class="btn min-h-8 px-3">Çıkar</button>`}</li>`).join('');
    };
    draw();
    list.addEventListener('click', async (e) => {
      const m = state.members.find((x) => x.userId === (e.target as HTMLElement).closest<HTMLElement>('[data-kick]')?.dataset.kick);
      if (!m || !confirm(`${m.name} üyelikten çıkarılsın mı? Listesi ve notları da silinir.`)) return;
      try { await store.removeMember(m.userId); draw(); redraw(); say(`${m.name} çıkarıldı.`); }
      catch (err) { say(`Çıkarılamadı: ${message(err)}`); }
    });
    find<HTMLFormElement>('[data-add]').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.currentTarget as HTMLFormElement;
      const d = new FormData(form);
      const btn = form.querySelector('button')!;
      const tell = (s: string) => { find('[data-addstate]').textContent = s; };
      const name = String(d.get('name')).trim();
      btn.disabled = true;
      try {
        const fresh = await store.addMember(String(d.get('email')), name, String(d.get('pass')));
        form.reset(); draw(); redraw();
        tell(fresh ? `${name} eklendi, artık giriş yapabilir.` : `${name} eklendi. Bu e-postanın hesabı zaten vardı, eski şifresiyle girer.`);
      } catch (err) { tell(`Eklenemedi: ${message(err)}`); }
      btn.disabled = false;
    });
  }
  show();
}

/* ---------- Ekleme penceresi ---------- */
export function openAdd(redraw: () => void) {
  body.innerHTML = `<div class="p-5 sm:p-7">
    <h2 id="dName" class="pr-12 text-[24px] leading-tight">Film ya da dizi ekle</h2>
    <input data-find type="text" autocomplete="off" class="field mt-5 w-full" placeholder="Adını yaz" aria-label="Eklenecek filmin ya da dizinin adı" autofocus />
    <p data-state class="mt-3 min-h-5 text-[13px] text-mute" aria-live="polite"></p>
    <ul data-hits class="max-h-[56dvh] overflow-y-auto"></ul>
  ${CLOSE}</div>`;
  const say = (s: string) => { find('[data-state]').textContent = s; };
  const list = find('[data-hits]');
  const input = find<HTMLInputElement>('[data-find]');
  let hits: Hit[] = [];
  let timer = 0;
  let turn = 0; // eski aramanın geç gelen sonucu yenisinin üstüne yazmasın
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
          ${h.poster ? `<span class="poster bg-surface-2" aria-hidden="true"><img src="https://image.tmdb.org/t/p/w92${h.poster}" alt="" loading="lazy" /></span>` : '<span class="poster bg-surface-2" aria-hidden="true"></span>'}
          <span class="min-w-0"><span class="block truncate font-display text-[15px] font-semibold">${esc(h.name)}</span>
            <span class="block text-[13px] text-mute">${h.year ? `${h.year}, ` : ''}${h.kind}</span></span></button></li>`).join('');
      } catch (e) { if (mine === turn && list.isConnected) say(message(e)); }
    }, 350);
  });
  list.addEventListener('click', async (e) => {
    const h = hits[Number((e.target as HTMLElement).closest<HTMLElement>('[data-hit]')?.dataset.hit ?? -1)];
    if (!h) return;
    say('Açılıyor.');
    try {
      const t = await store.pick(h);
      if (dlg.open && list.isConnected) openTitle(t, undefined, redraw);
    } catch (err) { if (list.isConnected) say(message(err)); }
  });
  show();
}
