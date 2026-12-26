-- ============================================================
-- Cellist veritabanı. Cellocation ile aynı Supabase projesinde, ayrı tablolarda durur (adları cl_ ile başlar).
-- Supabase → SQL Editor → New query → bu dosyanın tamamını yapıştır → Run.
-- Cellocation tablolarına dokunmaz. Tekrar çalıştırmak zarar vermez.
-- ============================================================

-- Üyeler: siteye girebilen kişiler. is_admin olan yeni üye ekler, puanı "Cellist puanı" olarak görünür.
create table if not exists public.cl_members (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  name       text not null check (length(name) between 1 and 40),
  is_admin   boolean not null default false,
  created_at timestamptz not null default now()
);

-- Film ve dizi kataloğu (herkes için ortak)
create table if not exists public.cl_titles (
  id       text primary key check (id ~ '^tt[0-9]{7,10}$'),          -- IMDb numarası
  name     text not null,
  original text not null default '',
  kind     text not null check (kind in ('film', 'dizi')),
  year     int  not null default 0,
  genres   text[] not null default '{}',
  imdb     numeric(3,1),
  votes    int,
  poster   text not null default '' check (poster = '' or poster ~ '^/[A-Za-z0-9_-]+\.(jpg|png)$')  -- TMDB'deki resmin yolu, resmin kendisi değil
);

-- Kişilerin listeleri
create table if not exists public.cl_entries (
  user_id  uuid not null default auth.uid() references public.cl_members(user_id) on delete cascade,
  title_id text not null references public.cl_titles(id),
  status   text not null check (status in ('izlendi', 'izlenecek')),
  rating   smallint check (rating between 1 and 10),
  rated_at date,
  primary key (user_id, title_id),
  check (status = 'izlendi' or rating is null)
);

-- Notlar ayrı tabloda: listeler üyeler arasında görünür, notları sadece yazan görür
create table if not exists public.cl_notes (
  user_id  uuid not null default auth.uid() references public.cl_members(user_id) on delete cascade,
  title_id text not null references public.cl_titles(id),
  note     text not null check (length(note) <= 4000),
  primary key (user_id, title_id)
);

create or replace function public.cl_is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cl_members where user_id = (select auth.uid()));
$$;
create or replace function public.cl_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cl_members where user_id = (select auth.uid()) and is_admin);
$$;

-- Yönetici, Supabase'de açılmış bir hesabı e-postasıyla üye yapar
create or replace function public.cl_add_member(p_email text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid;
begin
  if not public.cl_is_admin() then raise exception 'yetki yok'; end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is null then raise exception 'hesap yok'; end if;
  insert into public.cl_members (user_id, name) values (uid, trim(p_name))
  on conflict (user_id) do update set name = excluded.name;
end $$;

-- ---------- Güvenlik (Row Level Security) ----------
alter table public.cl_members enable row level security;
alter table public.cl_titles  enable row level security;
alter table public.cl_entries enable row level security;
alter table public.cl_notes   enable row level security;

drop policy if exists "uyeler okur" on public.cl_members;
create policy "uyeler okur" on public.cl_members for select to authenticated using (public.cl_is_member());
drop policy if exists "yonetici cikarir" on public.cl_members;
create policy "yonetici cikarir" on public.cl_members for delete to authenticated using (public.cl_is_admin() and not is_admin);

drop policy if exists "uyeler okur" on public.cl_titles;
create policy "uyeler okur" on public.cl_titles for select to authenticated using (public.cl_is_member());
drop policy if exists "uyeler ekler" on public.cl_titles;
create policy "uyeler ekler" on public.cl_titles for insert to authenticated with check (public.cl_is_member());

drop policy if exists "uyeler okur" on public.cl_entries;
create policy "uyeler okur" on public.cl_entries for select to authenticated using (public.cl_is_member());
drop policy if exists "kendi ekler" on public.cl_entries;
create policy "kendi ekler" on public.cl_entries for insert to authenticated with check (user_id = (select auth.uid()) and public.cl_is_member());
drop policy if exists "kendi degistirir" on public.cl_entries;
create policy "kendi degistirir" on public.cl_entries for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "kendi siler" on public.cl_entries;
create policy "kendi siler" on public.cl_entries for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "kendi notu" on public.cl_notes;
create policy "kendi notu" on public.cl_notes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and public.cl_is_member());

-- ---------- Erişim izinleri ----------
revoke all on public.cl_members, public.cl_titles, public.cl_entries, public.cl_notes from anon, authenticated;
grant select, delete on public.cl_members to authenticated;
grant select, insert on public.cl_titles to authenticated;
grant select, insert, update, delete on public.cl_entries, public.cl_notes to authenticated;
revoke execute on function public.cl_add_member(text, text), public.cl_is_member(), public.cl_is_admin() from public, anon;
grant execute on function public.cl_add_member(text, text), public.cl_is_member(), public.cl_is_admin() to authenticated;

-- TMDB anahtarı: yönetici yazar, üyeler okur (afiş ve arama için tarayıcı kullanır)
create table if not exists public.cl_settings (
  key   text primary key,
  value text not null
);
alter table public.cl_settings enable row level security;
drop policy if exists "uyeler okur" on public.cl_settings;
create policy "uyeler okur" on public.cl_settings for select to authenticated using (public.cl_is_member());
drop policy if exists "yonetici yazar" on public.cl_settings;
create policy "yonetici yazar" on public.cl_settings for all to authenticated using (public.cl_is_admin()) with check (public.cl_is_admin());
revoke all on public.cl_settings from anon, authenticated;
grant select, insert, update, delete on public.cl_settings to authenticated;

-- Afiş ve Türkçe ad gelince katalogdaki filmi yönetici günceller
drop policy if exists "yonetici gunceller" on public.cl_titles;
create policy "yonetici gunceller" on public.cl_titles for update to authenticated using (public.cl_is_admin()) with check (public.cl_is_admin());
grant update on public.cl_titles to authenticated;

-- ---------- Cellocation yöneticisi burada da yönetici olur ----------
insert into public.cl_members (user_id, name, is_admin)
select user_id, 'Celil', true from public.admins
on conflict (user_id) do nothing;
