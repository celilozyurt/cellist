// Verinin geldiği yer. Veritabanı bağlıysa Supabase, değilse bellekteki örnek liste.
// Ekran kodu (app.ts) hangisi olduğunu bilmeden aynı fonksiyonları kullanır.
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import * as sample from '../data/sample';
import type { ImdbRow } from './imdb-csv';
import { SUPABASE_KEY, SUPABASE_URL, hasDb } from './config';
import { fold } from './titles';
import { details, lookup, search, type Hit } from './tmdb';
import type { Entry, Member, Title } from './types';

export const demo = !hasDb();

export const state = {
  /** Giriş yapan üye. null: giriş yapılmamış */
  me: null as Member | null,
  email: '',
  members: [] as Member[],
  entries: [] as Entry[],
  titles: new Map<string, Title>(),
  top: { film: [] as string[], dizi: [] as string[] },
};

/** Giriş doğru ama hesap Cellist üyesi değil */
export class NotMember extends Error {}

let sb: SupabaseClient;
const key = (userId: string, titleId: string) => `${userId}/${titleId}`;
let index = new Map<string, Entry>();
const reindex = () => { index = new Map(state.entries.map((e) => [key(e.userId, e.titleId), e])); };

export const entryOf = (userId: string | undefined, titleId: string) => (userId ? index.get(key(userId, titleId)) : undefined);
/** Sitenin sahibi: Cellist puanı onun puanıdır, girişsiz ziyaretçi onun listesini görür */
export const siteOwner = () => state.members.find((m) => m.isAdmin);
export const cellist = (titleId: string) => entryOf(siteOwner()?.userId, titleId)?.rating ?? null;

/** Veritabanı bağlantısı; lists.ts da kullanır */
export const db = () => sb;
export function check<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}
/** Supabase tek istekte en çok 1000 satır verir; uzun listeleri parça parça okur */
async function all<T>(table: string, order: string[]): Promise<T[]> {
  const out: T[] = [];
  for (;;) {
    let q = sb.from(table).select('*');
    for (const o of order) q = q.order(o);
    const part = check(await q.range(out.length, out.length + 999)) as T[];
    out.push(...part);
    if (part.length < 1000) return out;
  }
}

async function loadTop() {
  const r = await fetch(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/data/top250.json`);
  if (!r.ok) throw new Error('Top 250 listesi okunamadı');
  const d = (await r.json()) as { film: Title[]; dizi: Title[] };
  for (const kind of ['film', 'dizi'] as const) {
    state.top[kind] = d[kind].map((t) => t.id);
    for (const t of d[kind]) state.titles.set(t.id, t);
  }
}

/** En İyiler sayfasındaki yapımlar, en iyiden başlayarak. Dosya büyük olduğu için sayfa ilk açıldığında indirilir. */
export const best = { film: [] as Title[], dizi: [] as Title[] };
type BestRow = [string, string, string, number, number[], number, number, string, string];
let bestLoad: Promise<void> | undefined;
export const loadBest = () => (bestLoad ??= (async () => {
  const r = await fetch(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/data/best.json`);
  if (!r.ok) throw new Error('En İyiler listesi okunamadı');
  const d = (await r.json()) as { genres: string[]; film: BestRow[]; dizi: BestRow[] };
  for (const kind of ['film', 'dizi'] as const)
    best[kind] = d[kind].map(([id, name, original, year, genres, imdb, votes, poster, countries]) =>
      ({ id, name, original, kind, year, genres: genres.map((g) => d.genres[g]), imdb: imdb / 10, votes, poster, countries: countries ? countries.split(' ') : [] }));
})().catch((e) => { bestLoad = undefined; throw e; }));

interface EntryRow { user_id: string; title_id: string; status: Entry['status']; rating: number | null; rated_at: string | null }

async function loadMember(session: Session) {
  const list = await loadLists(session.user.id);
  state.me = list.find((m) => m.userId === session.user.id)!;
  state.email = session.user.email ?? '';
}

/** Veritabanının izin verdiği kadarını okur: üyeye bütün listeler, girişsiz ziyaretçiye sadece yöneticinin listesi */
async function loadLists(userId?: string): Promise<Member[]> {
  const members = check(await sb.from('cl_members').select('*').order('created_at')) as { user_id: string; name: string; is_admin: boolean }[];
  const list = members.map((m) => ({ userId: m.user_id, name: m.name, isAdmin: m.is_admin }));
  if (userId && !list.some((m) => m.userId === userId)) throw new NotMember();
  const [titles, entries] = await Promise.all([all<Title>('cl_titles', ['id']), all<EntryRow>('cl_entries', ['user_id', 'title_id'])]);
  // Top 250 dosyasındaki puan daha yeni; veritabanından sadece Türkçe adı ve afişi al
  for (const t of titles) {
    const top = state.titles.get(t.id);
    if (!top) state.titles.set(t.id, t);
    else if (t.poster) state.titles.set(t.id, { ...top, name: t.name, original: t.original, poster: t.poster });
  }
  state.members = list;
  state.entries = entries.map((e) => ({ userId: e.user_id, titleId: e.title_id, status: e.status, rating: e.rating, ratedAt: e.rated_at ?? '' }));
  reindex();
  return list;
}

export async function boot() {
  await loadTop();
  if (demo) {
    for (const t of sample.titles) state.titles.set(t.id, t);
    state.members = sample.members;
    state.entries = sample.entries;
    state.me = sample.members[0];
    reindex();
    return;
  }
  const { createClient } = await import('@supabase/supabase-js');
  sb = createClient(SUPABASE_URL, SUPABASE_KEY);
  const { data } = await sb.auth.getSession();
  if (data.session) await loadMember(data.session);
  else await loadLists().catch(console.warn); // okunamazsa giriş ekranı çıkar
}

export async function signIn(login: string, password: string) {
  const { data, error } = await sb.auth.signInWithPassword({ email: toEmail(login), password });
  if (error) throw new Error(error.code === 'invalid_credentials' ? 'Kullanıcı adı ya da şifre hatalı.' : `Giriş yapılamadı: ${error.message}`);
  await loadMember(data.session);
}
export async function signOut() {
  // Sadece bu tarayıcıdan çık; aynı hesapla açık Cellocation paneline dokunma
  await sb.auth.signOut({ scope: 'local' });
}
export async function changePassword(password: string) {
  const { error } = await sb.auth.updateUser({ password });
  if (error) throw new Error(error.message);
}

/** Filmi ortak kataloğa ekler; zaten varsa dokunmaz */
export async function keepTitle(titleId: string) {
  const { id, name, original, kind, year, genres, imdb, votes, poster } = state.titles.get(titleId)!;
  check(await sb.from('cl_titles').upsert({ id, name, original, kind, year, genres, imdb, votes, poster }, { onConflict: 'id', ignoreDuplicates: true }));
}

/** Kaydı yazar. next null ise listeden çıkarır. */
export async function save(titleId: string, next: Pick<Entry, 'status' | 'rating' | 'ratedAt'> | null) {
  const userId = state.me!.userId;
  if (!demo) {
    if (next) {
      await keepTitle(titleId);
      check(await sb.from('cl_entries').upsert({ user_id: userId, title_id: titleId, status: next.status, rating: next.rating, rated_at: next.ratedAt || null }));
    } else {
      check(await sb.from('cl_notes').delete().eq('user_id', userId).eq('title_id', titleId));
      check(await sb.from('cl_entries').delete().eq('user_id', userId).eq('title_id', titleId));
    }
  } else if (!next) sample.notes.delete(titleId);
  state.entries = state.entries.filter((e) => !(e.userId === userId && e.titleId === titleId));
  if (next) state.entries.push({ userId, titleId, ...next });
  reindex();
}

/** IMDb dosyasındaki puanları listeme yazar. Aynı film varsa IMDb'deki puan geçerli olur, notlara dokunmaz. */
export async function importRatings(rows: ImdbRow[]) {
  const userId = state.me!.userId;
  // Katalogda olan filmin bilgisi (Türkçe ad, afiş) korunur
  const titles = rows.map((r) => state.titles.get(r.t.id) ?? r.t);
  if (!demo) {
    for (let i = 0; i < rows.length; i += 500) {
      const pick = titles.slice(i, i + 500).map(({ id, name, original, kind, year, genres, imdb, votes, poster }) =>
        ({ id, name, original, kind, year, genres, imdb, votes, poster }));
      check(await sb.from('cl_titles').upsert(pick, { onConflict: 'id', ignoreDuplicates: true }));
      check(await sb.from('cl_entries').upsert(rows.slice(i, i + 500).map((r) =>
        ({ user_id: userId, title_id: r.t.id, status: 'izlendi', rating: r.rating, rated_at: r.ratedAt || null }))));
    }
  }
  for (const t of titles) state.titles.set(t.id, t);
  const ids = new Set(rows.map((r) => r.t.id));
  state.entries = state.entries.filter((e) => !(e.userId === userId && ids.has(e.titleId)));
  for (const r of rows) state.entries.push({ userId, titleId: r.t.id, status: 'izlendi', rating: r.rating, ratedAt: r.ratedAt });
  reindex();
}

export async function loadNote(titleId: string): Promise<string> {
  if (demo) return sample.notes.get(titleId) ?? '';
  const row = check(await sb.from('cl_notes').select('note').eq('user_id', state.me!.userId).eq('title_id', titleId).maybeSingle());
  return row?.note ?? '';
}
export async function saveNote(titleId: string, note: string) {
  if (demo) sample.notes.set(titleId, note);
  else check(await sb.from('cl_notes').upsert({ user_id: state.me!.userId, title_id: titleId, note }));
}

/** Yönetici TMDB anahtarını kaydeder. Yanlış anahtar kaydedilmesin diye önce denenir. */
export async function saveTmdbKey(key: string) {
  await lookup({ id: 'tt0068646', name: '', original: '', kind: 'film', year: 0, genres: [], imdb: null, votes: null, poster: '' }, key);
  check(await sb.from('cl_settings').upsert({ key: 'tmdb', value: key }));
  tmdbKey = key;
}

let ratings: Promise<Record<string, number>> | undefined;
/** IMDb puanları (87 = 8,7). Dosya büyük olduğu için sadece gerekince, bir kez indirilir. */
const loadRatings = () => (ratings ??= fetch(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/data/ratings.json`).then((r) => {
  if (!r.ok) throw new Error('IMDb puanları okunamadı');
  return r.json();
}).catch((e) => { ratings = undefined; throw e; }));

/** Listelerdeki filmlerin IMDb puanını güncel dosyadan yeniler */
export async function refreshRatings() {
  const all = await loadRatings();
  for (const t of state.titles.values()) {
    const n = all[t.id];
    if (n) state.titles.set(t.id, { ...t, imdb: n / 10 });
  }
}

let tmdbKey = '';
async function readKey(): Promise<string> {
  tmdbKey ||= (check(await sb.from('cl_settings').select('value').eq('key', 'tmdb').maybeSingle())?.value as string | undefined) ?? '';
  return tmdbKey;
}
export async function searchTitles(q: string): Promise<Hit[]> {
  const key = await readKey();
  if (!key) throw new Error('Arama için yöneticinin Yönetim paneline TMDB anahtarını girmesi gerekiyor.');
  return search(q, key);
}
/** Arama sonucunu kataloğa hazırlar. Listeye yazma işini save yapar. */
export async function pick(h: Hit): Promise<Title> {
  const [t, all] = await Promise.all([details(h, await readKey()), loadRatings().catch(() => ({}) as Record<string, number>)]);
  if (!t) throw new Error('Bu yapımın IMDb kaydı yok, o yüzden eklenemiyor.');
  const known = state.titles.get(t.id);
  if (known) return known;
  if (all[t.id]) t.imdb = all[t.id] / 10;
  state.titles.set(t.id, t);
  return t;
}

let filling = false;
/** Afişi olmayan filmlerin afişini ve Türkçe adını bulup kataloğa yazar. Sadece yöneticide çalışır. */
export async function fillPosters(onProgress: (done: number, total: number) => void) {
  if (demo || filling || !state.me?.isAdmin) return;
  filling = true;
  try {
    const key = await readKey();
    if (!key) return;
    // Önce kişilerin listelerindekiler, sonra Top 250
    const listed = new Set(state.entries.map((e) => e.titleId));
    const todo = [...state.titles.values()].filter((t) => !t.poster).sort((a, b) => Number(listed.has(b.id)) - Number(listed.has(a.id)));
    for (let i = 0; i < todo.length; i += 20) {
      const found = (await Promise.all(todo.slice(i, i + 20).map((t) => lookup(t, key)))).filter((t) => t != null);
      if (found.length) check(await sb.from('cl_titles').upsert(found.map(({ id, name, original, kind, year, genres, imdb, votes, poster }) =>
        ({ id, name, original, kind, year, genres, imdb, votes, poster }))));
      for (const t of found) state.titles.set(t.id, t);
      onProgress(Math.min(i + 20, todo.length), todo.length);
    }
  } finally { filling = false; }
}

/* ---------- Kullanıcı adı ---------- */
// Supabase hesabı e-posta ister. Kullanıcı adı, gerçek olmayan bir adrese çevrilir; ekranda hiç görünmez.
const DOMAIN = '@cellist.invalid';
/** "Hilal Öz" → "hilaloz" */
export const slug = (s: string) => fold(s).replace(/[^a-z0-9._-]/g, '').slice(0, 30);
export const toEmail = (login: string) => (login.includes('@') ? login.trim().toLowerCase() : slug(login) + DOMAIN);
export const showLogin = (email: string) => (email.endsWith(DOMAIN) ? email.slice(0, -DOMAIN.length) : email);

/* ---------- Yönetim (veritabanı sadece yöneticiye izin verir) ---------- */
export interface User { userId: string; name: string; login: string; isAdmin: boolean; lastSignIn: string | null }

const ERRORS: Record<string, string> = {
  'yetki yok': 'Bunu sadece yönetici yapabilir.',
  'e-posta hatali': 'Kullanıcı adı ya da e-posta hatalı görünüyor.',
  'sifre hatali': 'Şifre en az 8 karakter olmalı ve çok uzun olmamalı.',
  'yonetici hesabi': 'Bu bir yönetici hesabı, şifresi buradan değişmez.',
  'uye yok': 'Bu üye artık yok. Sayfayı yenile.',
};
async function rpc<T>(name: string, args: Record<string, string> = {}): Promise<T> {
  const { data, error } = await sb.rpc(name, args);
  if (error?.code === 'PGRST202') throw new Error('Önce cellist-yonetim.sql dosyasını Supabase\'de bir kez çalıştır.');
  if (error) throw new Error(ERRORS[error.message] ?? error.message);
  return data as T;
}
export async function listUsers(): Promise<User[]> {
  const rows = await rpc<{ user_id: string; name: string; login: string; is_admin: boolean; last_sign_in_at: string | null }[]>('cl_users');
  state.members = rows.map((r) => ({ userId: r.user_id, name: r.name, isAdmin: r.is_admin }));
  return rows.map((r) => ({ userId: r.user_id, name: r.name, login: showLogin(r.login), isAdmin: r.is_admin, lastSignIn: r.last_sign_in_at }));
}
/** Hesap zaten varsa şifresi verilen şifre olur ve false döner */
export async function createUser(login: string, name: string, password: string): Promise<boolean> {
  if (!login.includes('@') && slug(login).length < 3) throw new Error('Kullanıcı adı en az 3 harf ya da rakam olmalı.');
  return (await rpc<string>('cl_create_member', { p_email: toEmail(login), p_name: name, p_password: password })) === 'yeni';
}
export const setPassword = (userId: string, password: string) => rpc<null>('cl_set_password', { p_user: userId, p_password: password });
export const renameUser = (userId: string, name: string) => rpc<null>('cl_rename_member', { p_user: userId, p_name: name });
export async function deleteUser(userId: string) {
  await rpc<null>('cl_delete_member', { p_user: userId });
  state.entries = state.entries.filter((e) => e.userId !== userId);
  reindex();
}
