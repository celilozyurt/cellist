// Yönetim bölümü: üye açma, şifre verme, ad değiştirme, silme ve TMDB anahtarı. Sadece yönetici görür;
// yetkiyi ayrıca veritabanı da denetler (supabase/cellist.sql).
import * as store from '../lib/store';
import { counts } from '../lib/titles';
import { esc } from './parts';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const pick = (s: string) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length];

/** Söylemesi kolay hazır şifre, örn. "lumika-4827" */
export function newPassword(): string {
  let s = '';
  for (let i = 0; i < 3; i++) s += pick('bdfgklmnprstvyz') + pick('aeiou');
  s += '-';
  for (let i = 0; i < 4; i++) s += pick('0123456789');
  return s;
}

/** Bilgisayardaki önizlemeden eklense bile üyeye yayındaki adres gitsin */
const siteUrl = () => `${import.meta.env.SITE}${import.meta.env.BASE_URL.replace(/\/$/, '')}/`;
const seen = (iso: string | null) =>
  iso ? `Son giriş: ${new Date(iso).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}` : 'Henüz giriş yapmadı';

export async function openAdmin(root: HTMLElement, posters: () => void) {
  root.innerHTML = `<div class="mx-auto max-w-[860px] pt-8">
    <h1 class="text-[26px]">Yönetim paneli</h1>
    <h2 class="mt-7 text-[17px]">Yeni üye</h2>
    <form data-new class="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
      <label class="lbl">Adı<input name="name" maxlength="40" required autocomplete="off" class="box" /></label>
      <label class="lbl">Kullanıcı adı<input name="login" maxlength="80" required autocomplete="off" autocapitalize="none" spellcheck="false" class="box" /></label>
      <label class="lbl">Şifre<input name="pass" minlength="8" maxlength="72" required autocomplete="off" autocapitalize="none" spellcheck="false" class="box" /></label>
      <button class="btn btn-main min-h-[43px]">Üye aç</button>
    </form>
    <p data-say class="mt-2 min-h-5 text-[13px] text-mute" aria-live="polite">Kullanıcı adı ve şifre hazır gelir, istersen değiştir.</p>
    <div data-card class="mt-2 rounded-xl border border-line-2 bg-surface p-4" hidden>
      <p data-cardtitle class="font-display text-[14px] font-bold"></p>
      <pre data-cardtext class="mt-2 font-sans text-[14px] leading-relaxed whitespace-pre-wrap select-all"></pre>
      <button type="button" data-copy class="btn mt-3">Kopyala</button>
    </div>
    <h2 class="mt-9 text-[17px]">Üyeler</h2>
    <ul data-users class="mt-2 border-t border-line"><li class="py-4 text-[14px] text-mute">Yükleniyor.</li></ul>
    <h2 class="mt-9 text-[17px]">Afişler</h2>
    <form data-tmdb class="mt-3 flex flex-wrap items-end gap-2">
      <label class="lbl min-w-[220px] flex-1">TMDB anahtarı<input name="key" type="password" required autocomplete="off" class="box" /></label>
      <button class="btn min-h-[43px]">Kaydet</button>
    </form>
    <p data-tmdbstate class="mt-2 min-h-5 text-[13px] text-mute" aria-live="polite">Kayıtlı anahtarı değiştirmen gerekirse yenisini buraya yapıştır.</p>
  </div>`;
  const find = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const say = (s: string) => { find('[data-say]').textContent = s; };
  const form = find<HTMLFormElement>('[data-new]');
  const input = (n: string) => form.elements.namedItem(n) as HTMLInputElement;
  const list = find('[data-users]');
  let users: store.User[] = [];

  /** Üyeye gönderilecek bilgiler */
  const share = (title: string, login: string, pass: string) => {
    find('[data-cardtitle]').textContent = title;
    find('[data-cardtext]').textContent = `Site: ${siteUrl()}\nKullanıcı adı: ${login}\nŞifre: ${pass}`;
    find('[data-copy]').textContent = 'Kopyala';
    find('[data-card]').hidden = false;
    find('[data-card]').scrollIntoView({ block: 'nearest' });
  };
  find('[data-copy]').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(find('[data-cardtext]').textContent!); find('[data-copy]').textContent = 'Kopyalandı'; }
    catch { getSelection()?.selectAllChildren(find('[data-cardtext]')); find('[data-copy]').textContent = 'Seçildi, Ctrl + C ile kopyala'; }
  });

  const drawUsers = () => {
    list.innerHTML = users.map((u) => {
      const n = counts(store.state.entries.filter((e) => e.userId === u.userId && e.status === 'izlendi')
        .flatMap((e) => { const t = store.state.titles.get(e.titleId); return t ? [{ t }] : []; }));
      return `<li data-user="${esc(u.userId)}" class="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line py-4">
        <span class="min-w-0 flex-1 basis-[240px]"><b class="block font-display text-[15px]">${esc(u.name)}</b>
          <span class="block text-[13px] [overflow-wrap:anywhere] text-mute">${esc(u.login)}</span>
          <span class="block text-[13px] text-mute">${n ? `${n} izledi. ` : ''}${seen(u.lastSignIn)}</span></span>
        ${u.isAdmin ? '<span class="text-[13px] text-mute">Yönetici</span>' : `<span class="flex flex-wrap gap-2">
          <button type="button" data-do="pass" class="btn min-h-9 px-3">Yeni şifre ver</button>
          <button type="button" data-do="name" class="btn min-h-9 px-3">Adını değiştir</button>
          <button type="button" data-do="del" class="btn min-h-9 px-3 text-danger">Sil</button></span>`}
      </li>`;
    }).join('');
  };
  const load = async () => {
    try { users = await store.listUsers(); if (list.isConnected) drawUsers(); }
    catch (e) { list.innerHTML = `<li class="py-4 text-[14px] text-danger">${esc(message(e))}</li>`; }
  };

  input('pass').value = newPassword();
  // Kullanıcı adı elle değiştirilmediyse addan kendiliğinden oluşur
  let touched = false;
  input('login').addEventListener('input', () => { touched = input('login').value !== ''; });
  input('name').addEventListener('input', () => { if (!touched) input('login').value = store.slug(input('name').value); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button')!;
    const [name, login, pass] = ['name', 'login', 'pass'].map((n) => input(n).value.trim());
    btn.disabled = true;
    try {
      const fresh = await store.createUser(login, name, pass);
      say(fresh ? '' : 'Bu hesap zaten vardı. Üye yapıldı ve şifresi yukarıda yazdığın şifre oldu.');
      share(`${name} giriş yapabilir. Bu bilgileri ona gönder:`, store.showLogin(store.toEmail(login)), pass);
      form.reset();
      touched = false;
      input('pass').value = newPassword();
      await load();
    } catch (err) { say(`Açılamadı: ${message(err)}`); }
    btn.disabled = false;
  });

  list.addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-do]');
    const li = btn?.closest<HTMLElement>('[data-user]');
    const u = users.find((x) => x.userId === li?.dataset.user);
    if (!btn || !li || !u) return;
    try {
      if (btn.dataset.do === 'pass') {
        if (!confirm(`${u.name} için yeni şifre oluşturulsun mu? Eski şifresi artık çalışmaz.`)) return;
        const pass = newPassword();
        btn.disabled = true;
        await store.setPassword(u.userId, pass);
        btn.disabled = false;
        say('');
        share(`${u.name} için yeni şifre. Bu bilgileri ona gönder:`, u.login, pass);
      } else if (btn.dataset.do === 'del') {
        if (!confirm(`${u.name} silinsin mi? Listesi, puanları ve notları da silinir, geri gelmez.`)) return;
        await store.deleteUser(u.userId);
        say(`${u.name} silindi.`);
        find('[data-card]').hidden = true;
        await load();
      } else {
        li.innerHTML = `<form class="flex w-full flex-wrap gap-2"><input name="n" maxlength="40" required class="box min-w-[180px] flex-1" aria-label="Yeni adı" value="${esc(u.name)}" /><button class="btn btn-main">Kaydet</button><button type="button" data-cancel class="btn">Vazgeç</button></form>`;
        li.querySelector('input')!.select();
        li.querySelector('[data-cancel]')!.addEventListener('click', drawUsers);
        li.querySelector('form')!.addEventListener('submit', async (ev) => {
          ev.preventDefault();
          try { await store.renameUser(u.userId, li.querySelector('input')!.value.trim()); await load(); }
          catch (err) { say(`Değişmedi: ${message(err)}`); drawUsers(); }
        });
      }
    } catch (err) { btn.disabled = false; say(`Olmadı: ${message(err)}`); }
  });

  find<HTMLFormElement>('[data-tmdb]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.currentTarget as HTMLFormElement;
    const tell = (s: string) => { find('[data-tmdbstate]').textContent = s; };
    tell('Anahtar deneniyor.');
    try { await store.saveTmdbKey(String(new FormData(f).get('key')).trim()); f.reset(); tell('Kaydedildi. Eksik afişler geliyor.'); posters(); }
    catch (err) { tell(`Kaydedilemedi: ${message(err)}`); }
  });
  await load();
}
