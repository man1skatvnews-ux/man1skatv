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