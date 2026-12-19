-- PENTING: jalankan operator-setup.sql LEBIH DULU (membuat fungsi adalah_operator()). Aturan "operator" di file ini
-- hanya berlaku untuk akun yang terdaftar di sana, bukan sembarang akun yang sudah login.
-- ============================================================
-- Jalankan di Supabase: menu SQL Editor > New query > tempel semua > Run.
-- Membuat tabel berita, tempat foto, dan aturan keamanannya.
-- Aman dijalankan berulang kali: yang sudah ada tidak membuat error,
-- dan izin serta aturan keamanan dibuat ulang agar selalu sesuai isi file ini.
-- ============================================================
create table if not exists public.berita (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  tanggal date not null default ((now() at time zone 'Asia/Jakarta')::date), -- tanggal WIB (UTC mundur sehari pukul 00:00-07:00 WIB)
  jenis text not null default 'Berita' check (jenis in ('Berita', 'Vlog', 'Dokumentasi', 'Program', 'Instagram', 'Video')),
  judul text not null,
  ringkasan text not null default '',
  isi text not null default '',
  cover text,
  foto text[] not null default '{}',
  ig text,
  tiktok text,
  youtube text,
  terbit boolean not null default false
);

-- Jenis "Program" dipakai untuk kartu di bagian Program; "Instagram" dan "Video" untuk galeri Instagram dan galeri video.
-- Untuk tabel yang sudah ada, daftar jenisnya diperbarui di sini.
alter table public.berita drop constraint if exists berita_jenis_check;
alter table public.berita add constraint berita_jenis_check check (jenis in ('Berita', 'Vlog', 'Dokumentasi', 'Program', 'Instagram', 'Video'));

-- "create table if not exists" di atas tidak mengubah tabel yang sudah ada, jadi bawaan tanggalnya diganti di sini.
-- "current_date" mengikuti zona waktu server (UTC): berita yang dibuat pukul 00:00-07:00 WIB jadi bertanggal kemarin.
-- Baris lama tidak diubah; kalau ada yang sudah terlanjur mundur sehari, betulkan tanggalnya lewat panel operator.
alter table public.berita alter column tanggal set default ((now() at time zone 'Asia/Jakarta')::date);

alter table public.berita enable row level security;

-- Izin akses ke tabel. WAJIB di proyek Supabase baru: tabel yang dibuat lewat SQL tidak otomatis bisa diakses
-- dari web (API). Tanpa baris ini muncul error "permission denied for table berita" saat menyimpan/memuat.
-- Izin hanya membuka pintu; baris mana yang boleh dilihat atau diubah tetap diatur oleh policy di bawah.
grant select on public.berita to anon;
grant select, insert, update, delete on public.berita to authenticated;

-- Pengunjung web utama: hanya boleh MEMBACA berita yang sudah terbit
drop policy if exists "publik membaca yang terbit" on public.berita;
create policy "publik membaca yang terbit" on public.berita for select using (terbit = true);

-- Operator (sudah login): boleh membaca semua, menambah, mengubah, menghapus
drop policy if exists "operator membaca semua" on public.berita;
create policy "operator membaca semua" on public.berita for select to authenticated using ((select public.adalah_operator()));

drop policy if exists "operator menambah" on public.berita;
create policy "operator menambah" on public.berita for insert to authenticated with check ((select public.adalah_operator()));

drop policy if exists "operator mengubah" on public.berita;
create policy "operator mengubah" on public.berita for update to authenticated using ((select public.adalah_operator())) with check ((select public.adalah_operator()));

drop policy if exists "operator menghapus" on public.berita;
create policy "operator menghapus" on public.berita for delete to authenticated using ((select public.adalah_operator()));

-- Tempat foto (publik dibaca, hanya operator yang boleh mengunggah)
-- Batas ukuran (10 MB) dan jenis berkas (hanya gambar) dijaga Storage sendiri, jadi berlaku juga untuk unggahan yang
-- tidak lewat panel. Kalau panel operator mengunggah format lain atau berkas lebih besar, ubah angkanya di sini.
-- "do update" supaya bucket yang sudah ada ikut mendapat batasnya.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('berita', 'berita', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "publik melihat foto" on storage.objects;
-- Policy SELECT untuk publik dibuang (baris drop di atas menghapusnya dari database yang sudah ada). Foto tetap tampil
-- lewat alamat (URL) karena bucket-nya publik, dan itu tidak memakai policy. Dengan policy itu siapa pun bisa MELIHAT
-- DAFTAR isi bucket lewat API, termasuk foto berita yang belum terbit.
-- Operator tetap diberi SELECT: Storage memakainya saat menghapus foto (remove) dan menimpa foto (upload dengan upsert).
drop policy if exists "operator melihat foto" on storage.objects;
create policy "operator melihat foto" on storage.objects for select to authenticated using (bucket_id = 'berita' and (select public.adalah_operator()));

drop policy if exists "operator mengunggah foto" on storage.objects;
create policy "operator mengunggah foto" on storage.objects for insert to authenticated with check (bucket_id = 'berita' and (select public.adalah_operator()));

drop policy if exists "operator menghapus foto" on storage.objects;
create policy "operator menghapus foto" on storage.objects for delete to authenticated using (bucket_id = 'berita' and (select public.adalah_operator()));