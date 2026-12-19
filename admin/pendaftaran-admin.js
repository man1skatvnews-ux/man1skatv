// ===== Panel operator: saklar buka/tutup pendaftaran kru =====
// Taruh di folder admin/ (admin/pendaftaran-admin.js). Dimuat setelah admin.js: login dan sambungan
// Supabase diurus admin.js (window.operatorSb).
// Saklarnya ada di tampilan Seleksi (admin/index.html, #saklar), di bawah deretan tombol jenis konten.
// Yang diubah: baris kunci = "pendaftaran_buka" di tabel "pengaturan" (dibuat pengaturan-setup.sql).
// Web utama membaca baris itu lewat pendaftaran.js: nyala = bagian pendaftaran tampil, mati = disembunyikan.
(() => {
  const $ = (s) => document.querySelector(s);
  const say = (el, text, ok) => {
    el.textContent = text;
    el.className = `msg ${ok ? "ok" : "err"}`;
  };
  const kartu = $("#saklar"),
    sw = $("#saklar-sw"),
    label = $("#saklar-label"),
    ket = $("#saklar-ket"),
    msg = $("#saklar-msg"),
    types = $("#types");
  if (!kartu || !sw) {
    console.error("pendaftaran-admin.js: blok #saklar tidak ada di admin/index.html");
    return;
  }

  // Kalau sambungan Supabase belum siap, tulisannya berubah dan sebabnya ada di Console (bukan macet diam-diam)
  const sb = window.operatorSb;
  if (!sb) {
    ket.textContent = "Sambungan ke Supabase belum siap. Lihat Console (F12).";
    console.error(
      "pendaftaran-admin.js: window.operatorSb kosong. Pastikan admin.js dimuat SEBELUM file ini dan tidak ada error di admin.js.",
    );
    return;
  }
  console.info("pendaftaran-admin.js: terpasang");

  const KUNCI = "pendaftaran_buka";
  let shown = null,
    seq = 0,
    menyimpan = false;

  // Satu tempat yang mengatur tampilan saklar untuk keadaan buka atau tutup
  const tampil = (buka) => {
    sw.checked = buka;
    kartu.classList.toggle("tutup", !buka);
    label.textContent = buka ? "Pendaftaran kru dibuka" : "Pendaftaran kru ditutup";
    ket.textContent = buka
      ? "Tombol Daftar tampil di beranda, halaman divisi, dan halaman daftar."
      : "Bagian pendaftaran disembunyikan dari web.";
  };

  // Tabel belum dibuat: kasus yang paling mungkin kalau pengaturan-setup.sql belum dijalankan
  const gagal = (err) =>
    /pengaturan|schema cache|does not exist|permission denied/i.test(
      String(err.message || err),
    )
      ? 'Tabel "pengaturan" belum siap. Buka Supabase > SQL Editor, tempel seluruh isi file pengaturan-setup.sql, klik Run, lalu muat ulang halaman ini.'
      : `Gagal: ${String(err.message || err)}`;

  // diam = true: pembaruan tanpa mengubah tampilan selagi menunggu (dipakai saat tombol Seleksi dibuka)
  async function muat(diam) {
    if (menyimpan) return;
    const saya = ++seq;
    if (!diam) {
      sw.disabled = true;
      ket.textContent = "Memuat...";
      say(msg, "", true);
    }
    const { data, error } = await sb
      .from("pengaturan")
      .select("nilai")
      .eq("kunci", KUNCI)
      .maybeSingle();
    if (saya !== seq) return; // keluar, masuk ulang, atau menyimpan selagi memuat
    if (error) {
      if (!diam) ket.textContent = "Status pendaftaran belum bisa dibaca.";
      say(msg, gagal(error), false);
      return;
    }
    tampil(!data || data.nilai !== false); // barisnya belum ada: dianggap dibuka, sama seperti di web
    say(msg, "", true);
    sw.disabled = false;
  }

  sw.addEventListener("change", async () => {
    if (menyimpan) return;
    const buka = sw.checked;
    menyimpan = true;
    seq++; // hasil muat yang masih berjalan dibuang, supaya tidak menimpa pilihan ini
    sw.disabled = true;
    say(msg, "Menyimpan...", true);
    const { error } = await sb
      .from("pengaturan")
      .upsert({ kunci: KUNCI, nilai: buka }, { onConflict: "kunci" });
    menyimpan = false;
    sw.disabled = false;
    if (error) {
      sw.checked = !buka; // dikembalikan ke keadaan sebelumnya
      say(msg, gagal(error), false);
      return;
    }
    tampil(buka);
    say(
      msg,
      buka
        ? "Pendaftaran dibuka. Bagian Daftar kembali tampil di web."
        : "Pendaftaran ditutup. Bagian Daftar disembunyikan dari web.",
      true,
    );
  });

  // Tombol Seleksi dibuka: ambil status terbaru (bisa saja diubah dari tempat lain)
  if (types)
    types.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (b && b.dataset.t === "seleksi" && shown) muat(true);
    });

  // Masuk atau keluar (formulir masuk diurus admin.js)
  function session(user) {
    const on = !!user;
    if (on === shown) return;
    shown = on;
    seq++;
    say(msg, "", true);
    if (on) muat(false);
  }
  sb.auth
    .getSession()
    .then(({ data }) => session(data.session && data.session.user));
  sb.auth.onAuthStateChange((_e, s) => session(s && s.user));
})();