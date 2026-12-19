// ===== Saklar pendaftaran kru MAN1SKA TV =====
// Dimuat oleh script.js (sama seperti search.js dan animasi.js), jadi aktif di semua halaman tanpa menyalin tag.
// Tugasnya satu: menanyakan ke Supabase apakah pendaftaran sedang DIBUKA (tabel "pengaturan", baris
// kunci = "pendaftaran_buka", diubah dari panel operator; lihat pengaturan-setup.sql), lalu memasang atau
// melepas kelas "daftar-tutup" di <html>. Semua perubahan tampilan diatur pendaftaran.css:
//   .saat-buka   tampil hanya selama pendaftaran dibuka (tombol Daftar, formulir, link "Daftar di sini")
//   .saat-tutup  tampil hanya selama pendaftaran ditutup (pesan "Pendaftaran ditutup")
// Status terakhir disimpan di localStorage, jadi kunjungan berikutnya langsung benar tanpa berkedip
// (index.html dan daftar.html memasangnya lewat satu baris <script> kecil di <head>).
// Database tidak bisa dihubungi, atau tabelnya belum dibuat: tampilan yang sedang berlaku dibiarkan.
// Pendaftaran dianggap dibuka kalau belum pernah ada status yang tersimpan.
(() => {
  "use strict";
  if (window.__pendaftaran) return;
  window.__pendaftaran = true;

  const me = document.currentScript;
  const html = document.documentElement;
  const folder = new URL(".", me ? me.src : location.href); // folder utama web
  const KUNCI = "pendaftaran_buka"; // baris di tabel pengaturan
  const CACHE = "daftar-tutup"; // nama catatan di localStorage ("1" = ditutup)

  // Halaman selain beranda dan daftar tidak memasang <link> pendaftaran.css, jadi dipasang di sini
  if (!document.querySelector('link[href*="pendaftaran.css"]')) {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = new URL("pendaftaran.css", folder).href;
    document.head.append(css);
  }

  const terapkan = (buka) => {
    html.classList.toggle("daftar-tutup", !buka);
    try {
      if (buka) localStorage.removeItem(CACHE);
      else localStorage.setItem(CACHE, "1");
    } catch (err) {
      /* penyimpanan dimatikan di browser: tidak apa-apa, hanya tanpa catatan */
    }
  };

  // Status terakhir yang diketahui dipasang dulu, selagi menunggu jawaban database
  try {
    html.classList.toggle("daftar-tutup", localStorage.getItem(CACHE) === "1");
  } catch (err) {
    /* abaikan */
  }

  // Alamat dan kunci Supabase: pakai yang sudah ada, atau muat supabase-config.js
  const config = () =>
    new Promise((ok, gagal) => {
      const ada = () =>
        typeof SUPABASE_URL !== "undefined" &&
        typeof SUPABASE_ANON_KEY !== "undefined";
      if (ada()) {
        ok();
        return;
      }
      let s = document.querySelector('script[src*="supabase-config.js"]');
      if (!s) {
        s = document.createElement("script");
        s.src = new URL("supabase-config.js", folder).href;
        document.head.append(s);
      }
      s.addEventListener("load", () =>
        ada()
          ? ok()
          : gagal(
              new Error(
                "supabase-config.js belum berisi SUPABASE_URL dan SUPABASE_ANON_KEY",
              ),
            ),
      );
      s.addEventListener("error", () =>
        gagal(
          new Error("supabase-config.js tidak ditemukan di folder utama web"),
        ),
      );
    });

  config()
    .then(() =>
      fetch(
        `${SUPABASE_URL}/rest/v1/pengaturan?select=nilai&kunci=eq.${KUNCI}`,
        { headers: { apikey: SUPABASE_ANON_KEY }, cache: "no-store" },
      ),
    )
    .then(async (r) => {
      if (r.ok) return r.json();
      throw new Error(`${r.status} ${await r.text().catch(() => "")}`.trim());
    })
    // Hanya nilai false yang menutup. Barisnya belum ada: dianggap dibuka.
    .then(([baris]) => terapkan(!baris || baris.nilai !== false))
    .catch((err) => {
      // Sebab sebenarnya ada di Console browser (F12). Kalau tabel "pengaturan" belum dibuat: jalankan pengaturan-setup.sql.
      console.warn(
        "pendaftaran.js: status pendaftaran belum bisa dibaca.",
        err.message || err,
      );
    });
})();