// ===== Cek hasil seleksi =====
// Daftar hasil (yang lolos maupun yang tidak) TIDAK dikirim ke browser. Tabel "seleksi" di Supabase tertutup untuk pengunjung; yang bisa dipanggil
// hanya dua fungsi database (lihat seleksi-setup.sql):
//   ada_pengumuman()        -> true/false: apakah ada pengumuman yang masih berlaku
//   cek_hasil(p_wa)         -> satu baris (nama, divisi, lolos) kalau nomor WhatsApp cocok, selain itu kosong.
//                              lolos = true: kartu "Selamat"; lolos = false: kartu "Tidak lolos" (dengan pesan penyemangat).
//                              Nomor yang tidak dimasukkan operator sama sekali hanya melihat "Belum ada hasil".
//                              Tebakan yang meleset dibatasi per alamat IP oleh database.
// Batas 1 minggu dijaga database, jadi setelah masa berlaku habis, halaman ini tetap kosong walau alamatnya dibuka langsung.
(() => {
  const form = document.querySelector("#hasil-form");
  if (!form) return;
  const kotak = document.querySelector("#hasil-isi");
  const status = form.querySelector("#hasil-status");
  const cari = form.querySelector('button[type="submit"]');
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"]/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
    );
  const siap =
    typeof SUPABASE_URL !== "undefined" &&
    typeof SUPABASE_ANON_KEY !== "undefined" &&
    !String(SUPABASE_URL).includes("ISI_");
  const rpc = (fn, body) =>
    fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    }).then(async (r) => {
      if (r.ok) return r.json();
      throw new Error(`${r.status} ${await r.text().catch(() => "")}`.trim());
    });
  const say = (teks, jenis) => {
    status.textContent = teks;
    status.className = `form-status ${jenis}`;
    status.hidden = false;
  };
  const pesan = (judul, teks) => {
    kotak.innerHTML = `<div class="daftar-ok" role="status"><h2>${judul}</h2><p>${teks}</p><a class="btn" href="index.html">Kembali ke beranda</a></div>`;
  };

  if (!siap) {
    pesan(
      "Belum bisa dibuka",
      "Halaman ini belum tersambung ke database. Coba lagi nanti.",
    );
    return;
  }
  rpc("ada_pengumuman", {})
    .then((ada) => {
      if (ada !== true)
        pesan(
          "Belum ada pengumuman",
          "Hasil seleksi belum diumumkan, atau masa pengumumannya sudah selesai.",
        );
    })
    .catch((err) =>
      console.error("Gagal memeriksa pengumuman:", err.message || err),
    );

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const wa = form.elements.wa.value.replace(/[\s.-]/g, "");
    if (!/^(\+62|62|0)8\d{7,12}$/.test(wa)) {
      say("Nomor WhatsApp belum benar. Tulis seperti 08123456789.", "err");
      form.elements.wa.focus();
      return;
    }
    cari.disabled = true;
    cari.textContent = "Mencari...";
    status.hidden = true;
    try {
      const [r] = await rpc("cek_hasil", { p_wa: wa });
      if (r) {
        const divisi = `${r.divisi.charAt(0).toUpperCase()}${r.divisi.slice(1)}`;
        // Database yang belum diperbarui (tanpa kolom status) membalas tanpa "lolos": dianggap lolos, sama seperti dulu
        const lolos = r.lolos !== false;
        kotak.innerHTML = lolos
          ? `<div class="hasil-kartu" role="status"><div class="hasil-blok"><p class="hasil-label">Lolos seleksi MAN1SKA TV</p><h2 tabindex="-1">Selamat, ${esc(r.nama)}!</h2></div><p class="hasil-divisi">Divisi ${esc(divisi)}</p><div class="hasil-aksi"><a class="btn" href="index.html">Kembali ke beranda</a></div></div>`
          : `<div class="hasil-kartu belum" role="status"><div class="hasil-blok"><p class="hasil-label">Tidak lolos seleksi MAN1SKA TV</p><h2 tabindex="-1">Mohon maaf, ${esc(r.nama)}</h2></div><p class="hasil-divisi">Mendaftar di Divisi ${esc(divisi)}</p><div class="hasil-aksi"><p class="hasil-ket">Terima kasih sudah mendaftar. Untuk kali ini kamu belum lolos seleksi kru MAN1SKA TV. Jangan berkecil hati: kabar pembukaan berikutnya kami umumkan di Instagram <a href="https://instagram.com/man1skatv" target="_blank" rel="noopener">@man1skatv</a>.</p><a class="btn" href="index.html">Kembali ke beranda</a></div></div>`;
        kotak.querySelector("h2").focus();
        return;
      }
      say(
        "Belum ada hasil untuk nomor ini. Periksa nomor WhatsApp: harus sama dengan yang kamu isi saat mendaftar. Kalau sudah benar, hasilmu mungkin belum diumumkan. Coba lagi nanti.",
        "info",
      );
    } catch (err) {
      console.error("Gagal memuat hasil:", err.message || err);
      say(
        String(err.message).includes("terlalu_banyak_percobaan")
          ? "Terlalu banyak percobaan. Tunggu beberapa menit, lalu coba lagi."
          : "Hasil belum bisa dimuat. Periksa sambungan internet lalu coba lagi.",
        "err",
      );
    }
    cari.disabled = false;
    cari.textContent = "Cek hasil";
  });
})();