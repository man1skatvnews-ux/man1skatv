-- PENTING: jalankan operator-setup.sql LEBIH DULU (membuat fungsi adalah_operator()). Aturan "operator" di file ini
-- hanya berlaku untuk akun yang terdaftar di sana, bukan sembarang akun yang sudah login.
-- ============================================================
-- Anggota divisi MAN1SKA TV.
-- Jalankan di Supabase: menu SQL Editor > New query > tempel semua > Run.
-- Terpisah dari supabase-setup.sql: tidak mengubah tabel berita sama sekali.
-- Aman dijalankan berulang kali.
-- ============================================================
create table if not exists public.anggota (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  divisi text not null check (divisi in ('inti', 'reporter', 'wartawan', 'cameraman', 'editor', 'layouter')),
  nama text not null,
  instagram text check (instagram ~ '^[A-Za-z0-9._]{1,30}$'), -- nama akun saja, tanpa @ (boleh kosong)
  foto text,                                                   -- alamat foto di Storage (boleh menyusul)
  urutan integer not null default 0,                           -- angka kecil tampil duluan
  nama_lengkap text,                                           -- pop up profil (kosong: pakai "nama")
  kata_kata text,                                              -- pop up profil (boleh kosong)
  fun_fact text,                                               -- pop up profil (boleh kosong)
  galeri text[] not null default '{}'                          -- pop up profil: sampai 3 foto lain (boleh kosong)
);

-- Tabel yang sudah dibuat sebelum ada pop up profil: kolom barunya ditambahkan di sini.
-- Data anggota yang sudah ada tidak berubah. Kalau kolomnya sudah ada, baris ini dilewati.
alter table public.anggota add column if not exists nama_lengkap text;
alter table public.anggota add column if not exists kata_kata text;
alter table public.anggota add column if not exists fun_fact text;
-- Foto lain di pop up (deretan foto di atas kata-kata). Anggota lama otomatis berisi daftar kosong.
alter table public.anggota add column if not exists galeri text[] not null default '{}';

-- Batas panjang (formulir di panel operator memakai batas yang sama)
alter table public.anggota drop constraint if exists anggota_profil_panjang;
alter table public.anggota add constraint anggota_profil_panjang
  check (char_length(nama_lengkap) <= 100 and char_length(kata_kata) <= 250 and char_length(fun_fact) <= 350);
alter table public.anggota drop constraint if exists anggota_galeri_maks;
alter table public.anggota add constraint anggota_galeri_maks check (cardinality(galeri) <= 3);

alter table public.anggota enable row level security;

grant select on public.anggota to anon;
grant select, insert, update, delete on public.anggota to authenticated;

-- Pengunjung web: hanya boleh membaca
drop policy if exists "publik membaca anggota" on public.anggota;
create policy "publik membaca anggota" on public.anggota for select using (true);

-- Operator (sudah login): menambah, mengubah, menghapus
drop policy if exists "operator menambah anggota" on public.anggota;
create policy "operator menambah anggota" on public.anggota for insert to authenticated with check ((select public.adalah_operator()));

drop policy if exists "operator mengubah anggota" on public.anggota;
create policy "operator mengubah anggota" on public.anggota for update to authenticated using ((select public.adalah_operator())) with check ((select public.adalah_operator()));

drop policy if exists "operator menghapus anggota" on public.anggota;
create policy "operator menghapus anggota" on public.anggota for delete to authenticated using ((select public.adalah_operator()));

-- Tempat foto anggota, terpisah dari foto berita (foto lain untuk pop up masuk ke folder galeri/ di bucket yang sama)
-- Batas ukuran (10 MB) dan jenis berkas (hanya gambar) dijaga Storage sendiri. "do update" supaya bucket yang sudah ada
-- ikut mendapat batasnya. Kalau panel operator mengunggah format lain atau berkas lebih besar, ubah angkanya di sini.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('anggota', 'anggota', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "publik melihat foto anggota" on storage.objects;
-- Policy SELECT untuk publik dibuang (baris drop di atas menghapusnya dari database yang sudah ada). Foto tetap tampil
-- lewat alamat (URL) karena bucket-nya publik; dengan policy itu siapa pun bisa MELIHAT DAFTAR isi bucket lewat API.
-- Operator tetap diberi SELECT: Storage memakainya saat menghapus foto (remove) dan menimpa foto (upload dengan upsert).
drop policy if exists "operator melihat foto anggota" on storage.objects;
create policy "operator melihat foto anggota" on storage.objects for select to authenticated using (bucket_id = 'anggota' and (select public.adalah_operator()));

drop policy if exists "operator mengunggah foto anggota" on storage.objects;
create policy "operator mengunggah foto anggota" on storage.objects for insert to authenticated with check (bucket_id = 'anggota' and (select public.adalah_operator()));

drop policy if exists "operator menghapus foto anggota" on storage.objects;
create policy "operator menghapus foto anggota" on storage.objects for delete to authenticated using (bucket_id = 'anggota' and (select public.adalah_operator()));

-- Minta Supabase membaca ulang struktur tabel, supaya kolom baru langsung bisa dipakai web
notify pgrst, 'reload schema';