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
where lower(email) in (lower('GANTI-DENGAN-EMAIL-OPERATOR@contoh.com'))
on conflict (user_id) do nothing;

-- Pengaman: tanpa satu pun operator, panel operator tidak bisa menyimpan apa pun
do $$
begin
  if not exists (select 1 from public.daftar_operator) then
    raise exception 'Belum ada operator: email di atas tidak ditemukan di Authentication > Users. Perbaiki emailnya, lalu Run lagi.';
  end if;
end $$;

notify pgrst, 'reload schema';