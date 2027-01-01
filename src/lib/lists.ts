// Üyelerin kendi açtığı listeler ve birbirine önerdiği filmler.
// Kimse eklenmemiş liste özeldir; kişi eklenince o kişiler de listeyi görür ve film ekler.
import { cellist, check, db, demo, entryOf, keepTitle, state } from './store';
import { score } from './titles';
import type { Item, Title } from './types';

export interface List { id: string; owner: string; name: string; people: string[]; items: { titleId: string; by: string | null; at: string }[] }
export interface Rec { from: string; to: string; titleId: string; at: string }

export const lists = {
  all: [] as List[],
  recs: [] as Rec[],
  /** Veritabanında liste tabloları var mı? (cellist-listeler.sql çalıştırıldı mı) */
  ready: false,
};

interface Rows {
  lists: { id: string; owner: string; name: string }[];
  people: { list_id: string; user_id: string }[];
  items: { list_id: string; title_id: string; added_by: string | null; added_at: string }[];
  recs: { from_user: string; to_user: string; title_id: string; created_at: string }[];
}

/** Görmeye iznim olan listeleri ve önerileri okur */
export async function loadMine() {
  if (demo || !state.me) return;
  const sb = db();
  const { data, error } = await sb.rpc('cl_my_lists');
  if (error?.code === 'PGRST202') { lists.ready = false; return; } // tablolar henüz kurulmamış
  const d = check({ data: data as Rows, error });
  // Site açıldıktan sonra başkasının eklediği filmler bellekte olmayabilir
  const missing = [...new Set([...d.items, ...d.recs].map((r) => r.title_id))].filter((id) => !state.titles.has(id));
  for (let i = 0; i < missing.length; i += 100)
    for (const t of check(await sb.from('cl_titles').select('*').in('id', missing.slice(i, i + 100))) as Title[]) state.titles.set(t.id, t);
  lists.all = d.lists.map((l) => ({
    ...l,
    people: d.people.filter((p) => p.list_id === l.id).map((p) => p.user_id),
    items: d.items.filter((i) => i.list_id === l.id).map((i) => ({ titleId: i.title_id, by: i.added_by, at: i.added_at })),
  }));
  lists.recs = d.recs.map((r) => ({ from: r.from_user, to: r.to_user, titleId: r.title_id, at: r.created_at }));
  lists.ready = true;
}

export const nameOf = (userId: string | null) => state.members.find((m) => m.userId === userId)?.name ?? 'Eski üye';
export const others = () => state.members.filter((m) => m.userId !== state.me?.userId);
export const isMine = (l: List) => l.owner === state.me?.userId;

/** "Özel" ya da "Hilal ve Can ile paylaşımlı" */
export function sharing(l: List): string {
  const names = [l.owner, ...l.people].filter((id) => id !== state.me?.userId).map(nameOf);
  return names.length ? `${new Intl.ListFormat('tr').format(names)} ile paylaşımlı` : 'Özel';
}

const item = (titleId: string, by: string | undefined, at: string): Item[] => {
  const t = state.titles.get(titleId);
  return t ? [{ t, e: entryOf(state.me?.userId, titleId), cellist: cellist(titleId), by, at }] : [];
};
export const itemsOf = (l: List): Item[] =>
  l.items.flatMap((i) => item(i.titleId, l.people.length ? `${i.by === state.me?.userId ? 'Sen ekledin' : `${nameOf(i.by)} ekledi`}` : undefined, i.at));

/** Bana önerilenler. Aynı filmi iki kişi önerdiyse tek satır olur. */
export function received(): Item[] {
  const by = new Map<string, Rec[]>();
  for (const r of lists.recs) if (r.to === state.me?.userId) by.set(r.titleId, [...(by.get(r.titleId) ?? []), r]);
  return [...by].flatMap(([id, rs]) => item(id, `${new Intl.ListFormat('tr').format(rs.map((r) => nameOf(r.from)))} önerdi`, rs[0].at));
}
/** Benim önerdiklerim; yanında önerdiğim kişinin o filmle ne yaptığı yazar */
export function sent(): Item[] {
  const to = new Map<string, Rec[]>();
  for (const r of lists.recs) if (r.from === state.me?.userId) to.set(r.titleId, [...(to.get(r.titleId) ?? []), r]);
  const did = (r: Rec) => {
    const e = entryOf(r.to, r.titleId);
    return !e ? 'henüz eklemedi' : e.status === 'izlenecek' ? 'sırasına ekledi' : e.rating == null ? 'izledi' : `izledi, ${score(e.rating)} verdi`;
  };
  return [...to].flatMap(([id, rs]) => item(id, rs.map((r) => `${nameOf(r.to)} ${did(r)}`).join('; '), rs[0].at));
}
/** Listeme almadığım ya da puanlamadığım öneriler */
export const waiting = () => received().filter((i) => !i.e).length;

/* ---------- Liste açma ve düzenleme ---------- */
export async function saveList(l: List | null, name: string, people: string[]): Promise<List> {
  const sb = db();
  const me = state.me!.userId;
  if (!l) {
    const row = check(await sb.from('cl_lists').insert({ owner: me, name }).select('*').single()) as Rows['lists'][number];
    l = { ...row, people: [], items: [] };
    lists.all.push(l);
  } else if (l.name !== name) {
    check(await sb.from('cl_lists').update({ name }).eq('id', l.id));
    l.name = name;
  }
  const add = people.filter((p) => !l.people.includes(p));
  const drop = l.people.filter((p) => !people.includes(p));
  if (add.length) check(await sb.from('cl_list_people').insert(add.map((user_id) => ({ list_id: l.id, user_id }))));
  for (const p of drop) check(await sb.from('cl_list_people').delete().eq('list_id', l.id).eq('user_id', p));
  l.people = people;
  return l;
}
/** Kendi listemi siler; başkasının listesiyse o listeden ayrılırım */
export async function dropList(l: List) {
  check(isMine(l)
    ? await db().from('cl_lists').delete().eq('id', l.id)
    : await db().from('cl_list_people').delete().eq('list_id', l.id).eq('user_id', state.me!.userId));
  lists.all = lists.all.filter((x) => x !== l);
}

export async function addTo(l: List, titleId: string) {
  if (l.items.some((i) => i.titleId === titleId)) return;
  const me = state.me!.userId;
  await keepTitle(titleId);
  // Ben bakarken başkası eklemiş olabilir; o zaman onun kaydı kalır
  check(await db().from('cl_list_items').upsert({ list_id: l.id, title_id: titleId, added_by: me }, { onConflict: 'list_id,title_id', ignoreDuplicates: true }));
  l.items.push({ titleId, by: me, at: new Date().toISOString() });
}
/** Listenin sahibi her filmi, diğerleri sadece kendi eklediğini çıkarabilir */
export const canRemove = (l: List, titleId: string) => isMine(l) || l.items.find((i) => i.titleId === titleId)?.by === state.me?.userId;
export async function removeFrom(l: List, titleId: string) {
  check(await db().from('cl_list_items').delete().eq('list_id', l.id).eq('title_id', titleId));
  l.items = l.items.filter((i) => i.titleId !== titleId);
}

/* ---------- Öneriler ---------- */
export const recommended = (to: string, titleId: string) => lists.recs.some((r) => r.from === state.me?.userId && r.to === to && r.titleId === titleId);
export async function recommend(to: string, titleId: string) {
  const from = state.me!.userId;
  await keepTitle(titleId);
  check(await db().from('cl_recs').upsert({ from_user: from, to_user: to, title_id: titleId }, { onConflict: 'to_user,title_id,from_user', ignoreDuplicates: true }));
  lists.recs.push({ from, to, titleId, at: new Date().toISOString() });
}
export async function unrecommend(to: string, titleId: string) {
  check(await db().from('cl_recs').delete().eq('from_user', state.me!.userId).eq('to_user', to).eq('title_id', titleId));
  lists.recs = lists.recs.filter((r) => !(r.from === state.me?.userId && r.to === to && r.titleId === titleId));
}
/** Bana gelen öneriyi kaldırır */
export async function dismiss(titleId: string) {
  check(await db().from('cl_recs').delete().eq('to_user', state.me!.userId).eq('title_id', titleId));
  lists.recs = lists.recs.filter((r) => !(r.to === state.me?.userId && r.titleId === titleId));
}
