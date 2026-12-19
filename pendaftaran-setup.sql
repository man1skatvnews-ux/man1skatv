-- ################################################################################
-- SETUP LENGKAP SUPABASE MAN1SKA TV  (satu skrip, urutannya sudah benar)
--
-- Penyebab error "function public.adalah_operator() does not exist": operator-setup.sql belum pernah dijalankan,
-- padahal semua file setup yang lain memakai fungsi itu. Skrip ini memuat ketujuh file dalam urutan yang benar.
--
-- LANGKAH:
--  1. Pastikan akun operatormu sudah ada: Supabase > Authentication > Users (buat dengan "Add user" kalau belum).
--     Pakai akun yang SAMA dengan yang dipakai untuk login ke panel operator (admin/).
--  2. Email operator di bagian "1. Daftar operator" sudah diisi: habibihumam6@gmail.com
--     Kalau akun login panel memakai email lain, ganti di bagian itu (cari: lower('habibihumam6@gmail.com')).
--     Lebih dari satu operator: pisahkan dengan koma, mis. lower('a@x.com'), lower('b@x.com').
--  3. Tempel SEMUA isi file ini di SQL Editor > New query > Run.
--     Kalau emailnya belum diganti atau tidak ditemukan, skrip berhenti dengan pesan "Belum ada operator" sebelum
--     bagian 2 sampai 7 dijalankan. Perbaiki emailnya lalu Run lagi: aman diulang.
--  4. Sesudah berhasil: Authentication > Sign In / Providers, matikan "Allow new users to sign up", lalu hapus
--     akun yang tidak kamu kenal di daftar Users.
--
-- Semua bagian aman dijalankan berulang kali. Bagian 7 memakai pg_cron: kalau belum aktif, hanya muncul peringatan
-- (aktifkan di Database > Extensions > pg_cron, lalu Run lagi), bagian lainnya tetap tersimpan.
-- ################################################################################


-- ################################################################################
-- 1. Daftar operator (siapa yang boleh mengelola web)
-- ################################################################################
-- ============================================================
-- Daftar operator: siapa yang boleh mengelola isi web. Jalankan di Supabase (SQL Editor) PALING PERTAMA,
-- sebelum supabase-setup.sql, anggota-setup.sql, seleksi-setup.sql, dan pengaturan-setup.sql. Aman dijalankan berulang kali.
--
-- Kenapa perlu: aturan "operator" yang lama berbunyi "siapa pun yang sudah login". Kalau pendaftaran akun di Supabase
-- terbuka, orang asing bisa membuat akun sendiri lalu mengubah berita dan anggota, dan membaca daftar seleksi
-- (berisi nomor WhatsApp pendaftar). Sekarang yang dihitung operator hanya akun yang terdaftar di tabel di bawah.
--
-- Langkah:
--  1. Pastikan akun operatormu sudah ada di Supabase: Authentication > Users (buat dengan "Add user" kalau belum).
--  2. Ganti email di bagian INSERT di bawah dengan email akun itu (lebih dari satu: pisahkan dengan koma).
--  3. Run. Lalu jalankan ULANG keempat file setup yang lain, supaya aturan lamanya terganti.
--  4. Di pengaturan Authentication, matikan "Allow new users to sign up". Di daftar Users, hapus akun yang tidak kamu kenal.
-- ============================================================
create table if not exists public.daftar_operator (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text,
  dibuat timestamptz not null default now()
);

-- Tabel tertutup untuk semua orang; hanya fungsi di bawah yang membacanya
alter table public.daftar_operator enable row level security;
revoke all on public.daftar_operator from anon, authenticated;

-- true kalau yang sedang login terdaftar sebagai operator. Dipakai semua aturan keamanan (policy) di database.
create or replace function public.adalah_operator() returns boolean
language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.daftar_operator where user_id = (select auth.uid()));
$$;
revoke all on function public.adalah_operator() from public;
grant execute on function public.adalah_operator() to authenticated;

-- GANTI email ini dengan email akun operator
insert into public.daftar_operator (user_id, email)
select id, email from auth.users
where lower(email) in (lower('habibihumam6@gmail.com'))
on conflict (user_id) do nothing;

-- Pengaman: tanpa satu pun operator, panel operator tidak bisa menyimpan apa pun
do $$
begin
  if not exists (select 1 from public.daftar_operator) then
    raise exception 'Belum ada operator: email di atas tidak ditemukan di Authentication > Users. Perbaiki emailnya, lalu Run lagi.';
  end if;
end $$;

notify pgrst, 'reload schema';

-- ################################################################################
-- 2. Berita, program, video, dan Instagram
-- ################################################################################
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

-- ################################################################################
-- 3. Anggota divisi
-- ################################################################################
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

-- ################################################################################
-- 4. Pengaturan web (saklar pendaftaran)
-- ################################################################################
-- PENTING: jalankan operator-setup.sql LEBIH DULU (membuat fungsi adalah_operator()). Aturan "operator" di file ini
-- hanya berlaku untuk akun yang terdaftar di sana, bukan sembarang akun yang sudah login.
-- ============================================================
-- Pengaturan web MAN1SKA TV (saklar on/off yang diatur dari panel operator).
-- Jalankan di Supabase: SQL Editor > New query > tempel semua > Run. Aman dijalankan berulang kali.
-- Terpisah dari tabel lain: tidak mengubah berita, anggota, maupun seleksi.
--
-- Saat ini isinya satu saklar:
--   pendaftaran_buka = true   -> bagian pendaftaran kru tampil (keadaan seperti sekarang)
--   pendaftaran_buka = false  -> bagian pendaftaran hilang dari beranda, halaman divisi, dan halaman daftar
--
-- Pengunjung web hanya boleh membaca. Yang boleh mengubah hanya operator (sudah login).
-- ============================================================
create table if not exists public.pengaturan (
  kunci text primary key check (kunci ~ '^[a-z0-9_]{1,50}$'),
  nilai boolean not null default true,
  diubah timestamptz not null default now()
);

create or replace function public.pengaturan_catat() returns trigger language plpgsql as $$
begin
  new.diubah := now();
  return new;
end $$;
drop trigger if exists pengaturan_catat on public.pengaturan;
create trigger pengaturan_catat before update on public.pengaturan for each row execute function public.pengaturan_catat();

alter table public.pengaturan enable row level security;

grant select on public.pengaturan to anon;
grant select, insert, update on public.pengaturan to authenticated;

drop policy if exists "publik membaca pengaturan" on public.pengaturan;
create policy "publik membaca pengaturan" on public.pengaturan for select using (true);

drop policy if exists "operator menambah pengaturan" on public.pengaturan;
create policy "operator menambah pengaturan" on public.pengaturan for insert to authenticated with check ((select public.adalah_operator()));

drop policy if exists "operator mengubah pengaturan" on public.pengaturan;
create policy "operator mengubah pengaturan" on public.pengaturan for update to authenticated using ((select public.adalah_operator())) with check ((select public.adalah_operator()));

-- Pendaftaran dibuka dulu (sama dengan tampilan web sekarang). Kalau barisnya sudah ada, nilainya tidak ditimpa.
insert into public.pengaturan (kunci, nilai) values ('pendaftaran_buka', true) on conflict (kunci) do nothing;

notify pgrst, 'reload schema';

-- Menutup / membuka pendaftaran langsung dari SQL Editor (cadangan, sebelum tombol di panel operator terpasang):
--   update public.pengaturan set nilai = false where kunci = 'pendaftaran_buka';   -- tutup
--   update public.pengaturan set nilai = true  where kunci = 'pendaftaran_buka';   -- buka

-- ################################################################################
-- 5. Hasil seleksi (versi baru dengan pembatas lebih kuat)
-- ################################################################################
-- PENTING: jalankan operator-setup.sql LEBIH DULU (membuat fungsi adalah_operator()). Aturan "operator" di file ini
-- hanya berlaku untuk akun yang terdaftar di sana, bukan sembarang akun yang sudah login.
-- ============================================================
-- Pengumuman hasil seleksi kru MAN1SKA TV.
-- Jalankan di Supabase: SQL Editor > New query > tempel semua > Run. Aman dijalankan berulang kali.
--
-- Cara kerjanya:
--  * Kolom "lolos": true = lolos, false = tidak lolos. Keduanya bisa membuka hasil.html dan melihat statusnya masing-masing.
--    Nomor yang tidak ada di tabel ini hanya melihat "Belum ada hasil".
--  * Tabel "seleksi" TERTUTUP untuk pengunjung web: tidak ada yang bisa membaca daftarnya, bahkan lewat alamat API.
--  * Pengunjung hanya bisa memanggil dua fungsi: ada_pengumuman() dan cek_hasil(wa).
--    cek_hasil hanya mengembalikan SATU baris (nama, divisi, dan status lolos atau tidak), itu pun kalau nomor WhatsApp-nya cocok. Tebakan yang salah dibatasi
--    per alamat IP (angkanya di dalam fungsi cek_hasil, saat ini 300 kali per 10 menit), supaya nomor tidak bisa
--    ditebak beruntun. Batas ini sengaja longgar: satu wifi sekolah dipakai banyak siswa, dan siswa yang belum
--    lolos juga terhitung "meleset". Menebak nomor acak tetap tidak praktis di batas ini: daftar yang lolos hanya
--    puluhan nomor di antara ratusan juta kemungkinan.
--  * Tiap baris berlaku 7 hari sejak ditambahkan. Setelah itu fungsi tidak mengembalikannya lagi dan tombol di beranda hilang.
--  * Operator (sudah login) boleh menambah, melihat, mengubah, dan menghapus lewat panel operator (admin/), tombol Seleksi.
-- ============================================================
create extension if not exists pgcrypto;

-- Nomor WhatsApp dirapikan ke bentuk 628xxxx (08xx, +62 8xx, dan 8xx hasil Google Sheets semuanya jadi sama)
create or replace function public.norm_wa(t text) returns text language sql immutable as $$
  select case
    when d like '0%' then '62' || substr(d, 2)
    when d like '8%' then '62' || d
    else d end
  from (select regexp_replace(coalesce(t, ''), '\D', '', 'g') as d) x
$$;

create table if not exists public.seleksi (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  nama text not null check (char_length(nama) <= 100),
  wa text not null,
  divisi text not null check (divisi in ('reporter', 'wartawan', 'cameraman', 'editor', 'layouter')),
  lolos boolean not null default true,                       -- true = lolos, false = tidak lolos (keduanya bisa membuka hasil.html)
  berlaku_sampai timestamptz not null default (now() + interval '7 days')
);

-- Tabel seleksi yang dibuat sebelum ada status: kolom barunya ditambahkan di sini. Baris yang sudah ada otomatis
-- berstatus lolos (sama dengan artinya dulu: yang ada di daftar = lolos). Kalau kolomnya sudah ada, baris ini dilewati.
alter table public.seleksi add column if not exists lolos boolean not null default true;

create or replace function public.seleksi_rapikan() returns trigger language plpgsql as $$
begin
  new.nama := regexp_replace(btrim(new.nama), '\s+', ' ', 'g');
  new.wa := public.norm_wa(new.wa);
  return new;
end $$;
drop trigger if exists seleksi_rapikan on public.seleksi;
create trigger seleksi_rapikan before insert or update on public.seleksi for each row execute function public.seleksi_rapikan();

alter table public.seleksi enable row level security;
revoke all on public.seleksi from anon;
grant select, insert, update, delete on public.seleksi to authenticated;

drop policy if exists "operator mengelola seleksi" on public.seleksi;
create policy "operator mengelola seleksi" on public.seleksi for all to authenticated using ((select public.adalah_operator())) with check ((select public.adalah_operator()));

-- Catatan tebakan yang meleset, untuk membatasi tebak-tebakan nomor. Tertutup untuk semua orang kecuali fungsi di bawah.
create table if not exists public.seleksi_percobaan (
  id bigint generated always as identity primary key,
  waktu timestamptz not null default now(),
  ip text not null,
  berhasil boolean not null
);
alter table public.seleksi_percobaan enable row level security;
revoke all on public.seleksi_percobaan from anon, authenticated;
-- Index untuk dua pertanyaan yang diajukan fungsi cek_hasil: "berapa tebakan meleset dari IP ini baru-baru ini"
-- (hitung) dan "mana yang sudah kedaluwarsa" (hapus). Tanpa ini keduanya membaca seluruh tabel di setiap panggilan.
create index if not exists seleksi_percobaan_ip_waktu on public.seleksi_percobaan (ip, waktu) where not berhasil;
create index if not exists seleksi_percobaan_waktu on public.seleksi_percobaan (waktu);

-- Dua pintu untuk pengunjung
create or replace function public.ada_pengumuman() returns boolean
language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.seleksi where berlaku_sampai > now());
$$;

-- Versi lama (nama + nomor) dibuang
drop function if exists public.cek_hasil(text, text);
-- Versi tanpa status (nama, divisi) juga dibuang: tipe balasannya berubah, dan "create or replace" tidak boleh mengubahnya.
-- (Izin eksekusi dipasang ulang di bagian bawah.)
drop function if exists public.cek_hasil(text);

-- Pembatas tebakan. Yang dicatat hanya tebakan yang MELESET (yang cocok tidak perlu dicatat).
--  * c_batas / c_jendela: jumlah tebakan meleset yang diizinkan per IP dalam jendela waktu. Ubah di sini kalau perlu.
--  * Alamat IP hanya dipercaya dari cf-connecting-ip, yang dipasang Cloudflare di depan Supabase dan menimpa isian
--    dari pengunjung. Isi x-forwarded-for TIDAK dipakai: elemen pertamanya bisa ditulis sendiri oleh pengirim,
--    jadi pembatasnya bisa dilewati dengan mengganti nilainya di tiap permintaan.
--  * Kalau cf-connecting-ip tidak ada, semua pengunjung masuk satu kelompok 'tak-dikenal' dengan batas 5 kali lipat,
--    supaya tidak saling mengunci dengan cepat. Setelah satu cek_hasil sungguhan, lihat kolom ip di tabel
--    seleksi_percobaan: kalau isinya alamat IP asli, berarti header-nya terbaca; kalau 'tak-dikenal', header itu
--    tidak sampai ke database dan batas per IP praktis jadi batas bersama.
--  * pg_advisory_xact_lock: permintaan dari IP yang sama diantre satu per satu. Tanpa ini, permintaan yang datang
--    bersamaan sama-sama membaca hitungan lama, lalu semuanya lolos melewati batas.
--  * Pembersihan catatan lama dijalankan di sekitar 1% panggilan (dibantu index), bukan di setiap panggilan.
create or replace function public.cek_hasil(p_wa text) returns table (nama text, divisi text, lolos boolean)
language plpgsql security definer set search_path = public as $$
declare
  c_batas constant int := 300;
  c_jendela constant interval := interval '10 minutes';
  h json := coalesce(nullif(current_setting('request.headers', true), '')::json, '{}'::json);
  v_ip text;
  v_batas int := c_batas;
  v_nama text;
  v_divisi text;
  v_lolos boolean;
begin
  v_ip := nullif(btrim(coalesce(h->>'cf-connecting-ip', '')), '');
  if v_ip is null then
    v_ip := 'tak-dikenal';
    v_batas := c_batas * 5;
  end if;

  perform pg_advisory_xact_lock(hashtext('cek_hasil:' || v_ip));

  if random() < 0.01 then
    delete from public.seleksi_percobaan p where p.waktu < now() - interval '1 day';
  end if;
  if (select count(*) from public.seleksi_percobaan p where p.ip = v_ip and not p.berhasil and p.waktu > now() - c_jendela) >= v_batas then
    raise exception 'terlalu_banyak_percobaan';
  end if;

  select s.nama, s.divisi, s.lolos into v_nama, v_divisi, v_lolos from public.seleksi s
    where s.berlaku_sampai > now() and s.wa = public.norm_wa(p_wa) limit 1;

  if v_nama is null then
    insert into public.seleksi_percobaan (ip, berhasil) values (v_ip, false);
    return;
  end if;
  return query select v_nama, v_divisi, v_lolos;
end $$;

revoke all on function public.ada_pengumuman() from public;
revoke all on function public.cek_hasil(text) from public;
grant execute on function public.ada_pengumuman() to anon, authenticated;
grant execute on function public.cek_hasil(text) to anon, authenticated;

notify pgrst, 'reload schema';

-- ################################################################################
-- 6. Pendaftaran kru (versi baru, disimpan di Supabase)
-- ################################################################################
-- PENTING: jalankan operator-setup.sql, pengaturan-setup.sql, dan seleksi-setup.sql LEBIH DULU
-- (tiga file itu membuat adalah_operator(), tabel pengaturan, dan norm_wa() yang dipakai file ini).
-- ============================================================
-- Pendaftaran kru MAN1SKA TV, disimpan langsung di Supabase (menggantikan pengiriman ke Google Form).
-- Jalankan di Supabase: SQL Editor > New query > tempel semua > Run. Aman dijalankan berulang kali.
--
-- Kenapa dipindah dari Google Form:
--  * Menutup pendaftaran lewat panel operator dulu hanya menyembunyikan formulir. Alamat formResponse dan kode entry.*
--    Google Form ada terbuka di daftar.js, jadi siapa pun tetap bisa mengirim langsung. Sekarang saklar
--    pendaftaran_buka dibaca oleh DATABASE di setiap pendaftaran: kalau ditutup, pendaftaran ditolak walau
--    pengirimnya melewati halaman web.
--  * Pengiriman ke Google Form memakai mode no-cors, jadi web tidak pernah tahu hasilnya: pendaftar selalu melihat
--    "terkirim" walau Form ditutup atau pertanyaannya berubah. Fungsi di bawah membalas sukses atau gagal dengan
--    sebenarnya, dan web hanya menampilkan "terkirim" kalau database benar-benar menyimpan.
--
-- Cara kerjanya:
--  * Tabel "pendaftar" TERTUTUP untuk pengunjung web. Pengunjung hanya bisa memanggil satu fungsi: daftar_kru().
--  * Satu nomor WhatsApp = satu baris. Mendaftar lagi dengan nomor yang sama memperbarui barisnya (bukan menambah),
--    jadi salah ketik bisa diperbaiki, dan mengirim berulang-ulang tidak menggembungkan tabel.
--  * Pendaftaran per alamat IP dibatasi (angkanya di dalam fungsi). Batasnya longgar karena satu wifi sekolah dipakai
--    banyak siswa; kalau ada pendaftaran massal dari satu wifi, naikkan c_batas.
--  * Operator (sudah login) boleh melihat, mengubah, dan menghapus. Panel operator (admin/) belum menampilkan tabel
--    ini: lihat lewat Supabase > Table Editor > pendaftar (bisa diekspor ke CSV dari sana).
-- ============================================================
create extension if not exists pgcrypto;

create table if not exists public.pendaftar (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  diperbarui timestamptz not null default now(),
  nama text not null check (char_length(nama) between 1 and 100),
  kelas text not null check (char_length(kelas) between 1 and 20),
  wa text not null check (wa ~ '^628[0-9]{7,12}$'),                     -- bentuk 628xxxx, dirapikan norm_wa()
  instagram text check (instagram ~ '^[A-Za-z0-9._]{1,30}$'),           -- nama akun saja, tanpa @ (boleh kosong)
  divisi text not null check (divisi in ('reporter', 'wartawan', 'cameraman', 'editor', 'layouter'))
);
create unique index if not exists pendaftar_wa_unik on public.pendaftar (wa);

alter table public.pendaftar enable row level security;
revoke all on public.pendaftar from anon;
grant select, insert, update, delete on public.pendaftar to authenticated;

drop policy if exists "operator mengelola pendaftar" on public.pendaftar;
create policy "operator mengelola pendaftar" on public.pendaftar for all to authenticated using ((select public.adalah_operator())) with check ((select public.adalah_operator()));

-- Catatan pendaftaran yang masuk, untuk membatasi per IP. Tertutup untuk semua orang kecuali fungsi di bawah.
create table if not exists public.pendaftar_percobaan (
  id bigint generated always as identity primary key,
  waktu timestamptz not null default now(),
  ip text not null
);
alter table public.pendaftar_percobaan enable row level security;
revoke all on public.pendaftar_percobaan from anon, authenticated;
create index if not exists pendaftar_percobaan_ip_waktu on public.pendaftar_percobaan (ip, waktu);
create index if not exists pendaftar_percobaan_waktu on public.pendaftar_percobaan (waktu);

-- Satu-satunya pintu pendaftaran. Kode galat yang dikembalikan (dibaca daftar.js):
--   pendaftaran_ditutup       saklar pendaftaran_buka bernilai false
--   data_tidak_valid          isian kosong, kepanjangan, atau bentuknya salah
--   terlalu_banyak_percobaan  batas per IP terlampaui
-- Alamat IP hanya dipercaya dari cf-connecting-ip (dipasang Cloudflare di depan Supabase). x-forwarded-for TIDAK
-- dipakai karena elemen pertamanya bisa ditulis sendiri oleh pengirim. Tanpa cf-connecting-ip, semua pengunjung masuk
-- kelompok 'tak-dikenal' dengan batas 5 kali lipat. pg_advisory_xact_lock mengantre permintaan dari IP yang sama,
-- supaya permintaan yang datang bersamaan tidak sama-sama lolos melewati batas.
create or replace function public.daftar_kru(p_nama text, p_kelas text, p_wa text, p_instagram text, p_divisi text) returns void
language plpgsql security definer set search_path = public as $$
declare
  c_batas constant int := 150;                    -- pendaftaran per IP dalam satu jendela
  c_jendela constant interval := interval '1 hour';
  h json := coalesce(nullif(current_setting('request.headers', true), '')::json, '{}'::json);
  v_ip text;
  v_batas int := c_batas;
  v_buka boolean;
  v_nama text;
  v_kelas text;
  v_wa text;
  v_ig text;
  v_divisi text;
begin
  -- Barisnya belum ada: dianggap dibuka (sama dengan pendaftaran.js)
  select g.nilai into v_buka from public.pengaturan g where g.kunci = 'pendaftaran_buka';
  if v_buka is false then
    raise exception 'pendaftaran_ditutup';
  end if;

  v_nama := regexp_replace(btrim(coalesce(p_nama, '')), '\s+', ' ', 'g');
  v_kelas := regexp_replace(btrim(coalesce(p_kelas, '')), '\s+', ' ', 'g');
  v_wa := public.norm_wa(p_wa);
  v_ig := nullif(btrim(ltrim(btrim(coalesce(p_instagram, '')), '@')), '');
  v_divisi := lower(btrim(coalesce(p_divisi, '')));
  if char_length(v_nama) not between 1 and 100
     or char_length(v_kelas) not between 1 and 20
     or v_wa !~ '^628[0-9]{7,12}$'
     or (v_ig is not null and v_ig !~ '^[A-Za-z0-9._]{1,30}$')
     or v_divisi not in ('reporter', 'wartawan', 'cameraman', 'editor', 'layouter') then
    raise exception 'data_tidak_valid';
  end if;

  v_ip := nullif(btrim(coalesce(h->>'cf-connecting-ip', '')), '');
  if v_ip is null then
    v_ip := 'tak-dikenal';
    v_batas := c_batas * 5;
  end if;
  perform pg_advisory_xact_lock(hashtext('daftar_kru:' || v_ip));

  if random() < 0.01 then
    delete from public.pendaftar_percobaan p where p.waktu < now() - interval '1 day';
  end if;
  if (select count(*) from public.pendaftar_percobaan p where p.ip = v_ip and p.waktu > now() - c_jendela) >= v_batas then
    raise exception 'terlalu_banyak_percobaan';
  end if;
  insert into public.pendaftar_percobaan (ip) values (v_ip);

  insert into public.pendaftar (nama, kelas, wa, instagram, divisi)
  values (v_nama, v_kelas, v_wa, v_ig, v_divisi)
  on conflict (wa) do update set
    nama = excluded.nama,
    kelas = excluded.kelas,
    instagram = excluded.instagram,
    divisi = excluded.divisi,
    diperbarui = now();
end $$;

revoke all on function public.daftar_kru(text, text, text, text, text) from public;
grant execute on function public.daftar_kru(text, text, text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';

-- ---------- Catatan untuk operator (dijalankan manual di SQL Editor, tidak ikut berjalan di sini) ----------
-- Meloloskan pendaftar ke daftar hasil seleksi (nama, nomor WA, divisi disalin; berlaku 7 hari sejak ditambahkan):
--   insert into public.seleksi (nama, wa, divisi)
--   select nama, wa, divisi from public.pendaftar where wa in ('6281234567890', '6285600000000');
-- Menandai SEMUA pendaftar yang belum ada di daftar seleksi sebagai tidak lolos (jalankan setelah yang lolos dimasukkan).
-- Mereka tetap bisa membuka hasil.html dan melihat statusnya "tidak lolos":
--   insert into public.seleksi (nama, wa, divisi, lolos)
--   select nama, wa, divisi, false from public.pendaftar p
--   where not exists (select 1 from public.seleksi s where s.wa = p.wa);
-- Menghapus data pendaftar setelah seleksi selesai (nomor WhatsApp tidak perlu disimpan selamanya):
--   delete from public.pendaftar where created_at < now() - interval '60 days';

-- ################################################################################
-- 7. Pembersihan data
-- ################################################################################
-- ============================================================
-- Pembersihan data MAN1SKA TV. Jalankan di Supabase: SQL Editor > New query > tempel semua > Run.
-- Aman dijalankan berulang kali. Jalankan SETELAH supabase-setup.sql dan seleksi-setup.sql.
--
-- Isinya dua hal:
--  1. Link kosong di tabel berita (ig, tiktok, youtube) dijadikan NULL, bukan "" (teks kosong).
--     Tanpa ini, filter "link tidak kosong" di web meloloskan baris yang tidak punya link.
--     Trigger di bawah merapikannya setiap kali panel operator menyimpan, jadi panel tidak perlu diubah.
--  2. Baris seleksi yang sudah kedaluwarsa benar-benar DIHAPUS (nomor WhatsApp pendaftar tidak tersimpan selamanya).
--     Sebelumnya kolom berlaku_sampai hanya menyembunyikan baris dari fungsi cek_hasil(), barisnya tetap ada.
-- ============================================================

-- ---------- 1. Link kosong jadi NULL ----------
update public.berita set
  ig = nullif(btrim(ig), ''),
  tiktok = nullif(btrim(tiktok), ''),
  youtube = nullif(btrim(youtube), '')
where ig is distinct from nullif(btrim(ig), '')
   or tiktok is distinct from nullif(btrim(tiktok), '')
   or youtube is distinct from nullif(btrim(youtube), '');

create or replace function public.berita_rapikan_tautan() returns trigger language plpgsql as $$
begin
  new.ig := nullif(btrim(new.ig), '');
  new.tiktok := nullif(btrim(new.tiktok), '');
  new.youtube := nullif(btrim(new.youtube), '');
  return new;
end $$;

drop trigger if exists berita_rapikan_tautan on public.berita;
create trigger berita_rapikan_tautan before insert or update on public.berita
  for each row execute function public.berita_rapikan_tautan();

-- ---------- 2. Hapus data seleksi kedaluwarsa ----------
-- Sekali sekarang: baris yang sudah lewat masa berlakunya lebih dari sehari.
delete from public.seleksi where berlaku_sampai < now() - interval '1 day';

-- Lalu otomatis tiap hari pukul 03:00 UTC (pg_cron). Kalau pg_cron belum aktif dan perintah di bawah gagal,
-- bagian ini dilewati dengan peringatan (bagian 1 tetap tersimpan). Aktifkan di Database > Extensions > pg_cron, lalu Run lagi.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'hapus-seleksi-kedaluwarsa';
  perform cron.schedule(
    'hapus-seleksi-kedaluwarsa',
    '0 3 * * *',
    $job$delete from public.seleksi where berlaku_sampai < now() - interval '1 day'$job$
  );
exception when others then
  raise warning 'Jadwal penghapusan otomatis belum terpasang (%). Aktifkan pg_cron di Database > Extensions, lalu Run lagi.', sqlerrm;
end $$;

notify pgrst, 'reload schema';