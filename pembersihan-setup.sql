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