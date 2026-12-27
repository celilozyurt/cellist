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

-- Yönetim: üyeleri yönetici açar, şifrelerini yönetici verir. Hiçbir adımda mail gitmez.
-- Kullanıcı adıyla açılan hesapların e-postası "ad@cellist.invalid" olarak tutulur (gerçek bir adres değildir).
drop function if exists public.cl_add_member(text, text);

-- Yönetici bu hesabın şifresine dokunabilir mi? (Yöneticilerin şifresi buradan değişmez)
create or replace function public.cl_protected(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = p_user)
      or exists (select 1 from public.cl_members where user_id = p_user and is_admin);
$$;

-- Hesap yoksa açar ('yeni'), varsa verilen şifreyi ona yazar ('vardi'); ikisinde de üye yapar
create or replace function public.cl_create_member(p_email text, p_name text, p_password text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid  uuid;
  mail text := lower(trim(p_email));
  sonuc text := 'vardi';
begin
  if not public.cl_is_admin() then raise exception 'yetki yok'; end if;
  if mail !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'e-posta hatali'; end if;
  if p_password is null or length(p_password) < 8 or octet_length(p_password) > 72 then raise exception 'sifre hatali'; end if;
  select id into uid from auth.users where lower(email) = mail limit 1;
  if uid is null then
    uid := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', mail,
      extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
    insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (uid::text, uid, jsonb_build_object('sub', uid::text, 'email', mail, 'email_verified', true), 'email', now(), now(), now());
    sonuc := 'yeni';
  else
    if public.cl_protected(uid) then raise exception 'yonetici hesabi'; end if;
    update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
      email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now() where id = uid;
  end if;
  insert into public.cl_members (user_id, name) values (uid, trim(p_name))
  on conflict (user_id) do update set name = excluded.name;
  return sonuc;
end $$;

-- Yönetim ekranındaki üye listesi
create or replace function public.cl_users()
returns table (user_id uuid, name text, login text, is_admin boolean, last_sign_in_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.cl_is_admin() then raise exception 'yetki yok'; end if;
  return query select m.user_id, m.name, u.email::text, m.is_admin, u.last_sign_in_at
    from public.cl_members m join auth.users u on u.id = m.user_id order by m.created_at;
end $$;

create or replace function public.cl_set_password(p_user uuid, p_password text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.cl_is_admin() then raise exception 'yetki yok'; end if;
  if p_password is null or length(p_password) < 8 or octet_length(p_password) > 72 then raise exception 'sifre hatali'; end if;
  if not exists (select 1 from public.cl_members where user_id = p_user) then raise exception 'uye yok'; end if;
  if public.cl_protected(p_user) then raise exception 'yonetici hesabi'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
    email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now() where id = p_user;
end $$;

create or replace function public.cl_rename_member(p_user uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.cl_is_admin() then raise exception 'yetki yok'; end if;
  update public.cl_members set name = trim(p_name) where user_id = p_user;
end $$;

-- Üyeyi, listesini ve notlarını siler. Kullanıcı adıyla açılmışsa hesabı da silinir;
-- gerçek e-postalı hesap Supabase'de kalır ama Cellist'e giremez.
create or replace function public.cl_delete_member(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.cl_is_admin() then raise exception 'yetki yok'; end if;
  if public.cl_protected(p_user) then raise exception 'yonetici hesabi'; end if;
  delete from public.cl_members where user_id = p_user;
  delete from auth.users where id = p_user and email like '%@cellist.invalid';
end $$;

revoke execute on function public.cl_protected(uuid) from public, anon, authenticated;
revoke execute on function public.cl_create_member(text, text, text), public.cl_users(), public.cl_set_password(uuid, text),
  public.cl_rename_member(uuid, text), public.cl_delete_member(uuid) from public, anon;
grant execute on function public.cl_create_member(text, text, text), public.cl_users(), public.cl_set_password(uuid, text),
  public.cl_rename_member(uuid, text), public.cl_delete_member(uuid) to authenticated;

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
revoke execute on function public.cl_is_member(), public.cl_is_admin() from public, anon;
grant execute on function public.cl_is_member(), public.cl_is_admin() to authenticated;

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

-- ---------- Girişsiz ziyaretçiler ----------
-- Linke sahip herkes, giriş yapmadan yöneticinin listesini ve puanlarını görür; hiçbir şey değiştiremez.
-- Diğer üyelerin listeleri ve bütün notlar kapalı kalır.
create or replace function public.cl_owner() returns uuid
language sql stable security definer set search_path = '' as $$
  select user_id from public.cl_members where is_admin order by created_at limit 1;
$$;
grant execute on function public.cl_owner() to anon, authenticated;

drop policy if exists "herkes yoneticiyi gorur" on public.cl_members;
create policy "herkes yoneticiyi gorur" on public.cl_members for select to anon using (user_id = (select public.cl_owner()));
drop policy if exists "herkes yoneticinin listesini gorur" on public.cl_entries;
create policy "herkes yoneticinin listesini gorur" on public.cl_entries for select to anon using (user_id = (select public.cl_owner()));
drop policy if exists "herkes okur" on public.cl_titles;
create policy "herkes okur" on public.cl_titles for select to anon using (true);
grant select on public.cl_members, public.cl_entries, public.cl_titles to anon;

-- ---------- Cellocation yöneticisi burada da yönetici olur ----------
insert into public.cl_members (user_id, name, is_admin)
select user_id, 'Celil', true from public.admins
on conflict (user_id) do nothing;

-- Site yeni fonksiyonu hemen görsün
notify pgrst, 'reload schema';
