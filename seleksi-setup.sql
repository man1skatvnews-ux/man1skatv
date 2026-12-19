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

-- ---------- Catatan untuk operator (dijalankan manual di SQL Editor, tidak ikut berjalan di sini) ----------
-- Menandai SEMUA pendaftar yang belum ada di daftar ini sebagai tidak lolos. Jalankan SETELAH yang lolos dimasukkan
-- (lewat panel operator, tombol Seleksi). Butuh tabel "pendaftar" dari pendaftaran-setup.sql.
--   insert into public.seleksi (nama, wa, divisi, lolos)
--   select nama, wa, divisi, false from public.pendaftar p
--   where not exists (select 1 from public.seleksi s where s.wa = p.wa);