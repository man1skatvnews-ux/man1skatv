// ===== Halaman pendaftaran kru MAN1SKA TV =====
// Pendaftaran disimpan di Supabase lewat fungsi database daftar_kru() (lihat pendaftaran-setup.sql, jalankan lebih dulu).
// Yang memutuskan adalah DATABASE, bukan halaman ini:
//  - saklar pendaftaran (panel operator) dibaca database di setiap pendaftaran, jadi kalau ditutup, kiriman ditolak
//    walau pengirimnya tidak lewat halaman ini;
//  - isian diperiksa ulang di database (pemeriksaan di halaman ini hanya supaya pesan salahnya cepat dan ramah);
//  - balasannya sukses atau gagal dengan sebenarnya. "Pendaftaran terkirim" hanya tampil kalau database membalas sukses.
// Kolom jebakan (honeypot) dan jeda 3 detik di bawah hanya penyaring robot di sisi browser; pengamannya yang sebenarnya
// adalah batas per IP dan pemeriksaan isian di fungsi database.
// Data pendaftar dilihat di Supabase > Table Editor > pendaftar.
(() => {
  const form = document.querySelector("#daftar-form");
  if (!form) return;
  const status = form.querySelector("#daftar-status");
  const kirim = form.querySelector('button[type="submit"]');
  const KET = {
    Reporter:
      "Tampil di depan kamera: meliput langsung di lapangan, mewawancarai narasumber, dan membawakan berita.",
    Wartawan:
      "Mencari dan memeriksa informasi, lalu menulisnya menjadi berita dan naskah yang jelas.",
    Cameraman:
      "Merekam gambar saat liputan dan siaran, dari menentukan sudut pengambilan sampai mengatur cahaya.",
    Editor:
      "Merangkai gambar, suara, dan teks menjadi tayangan yang rapi dan siap ditonton.",
    Layouter:
      "Merancang tampilan visual seperti poster, thumbnail, dan grafis di layar.",
  };

  const say = (teks, ok) => {
    status.textContent = teks;
    status.className = `form-status ${ok ? "ok" : "err"}`;
    status.hidden = false;
  };

  // Divisi: terpilih otomatis kalau datang dari halaman divisi (daftar.html?divisi=editor), dan keterangannya tampil di bawah pilihan
  const pilih = form.elements.divisi;
  const ket = form.querySelector("#divisi-ket");
  const tampilKet = () => {
    ket.textContent = KET[pilih.value] || "";
  };
  const awal = new URLSearchParams(location.search).get("divisi");
  const cocok = [...pilih.options].find(
    (o) =>
      o.value && o.value.toLowerCase() === String(awal || "").toLowerCase(),
  );
  if (cocok) pilih.value = cocok.value;
  pilih.addEventListener("change", tampilKet);
  tampilKet();

  const berhasil = () => {
    const ok = document.createElement("div");
    ok.className = "daftar-ok";
    ok.setAttribute("role", "status");
    ok.innerHTML =
      '<h2 tabindex="-1">Pendaftaran terkirim</h2><p>Terima kasih sudah mendaftar jadi kru MAN1SKA TV.</p><a class="btn" href="index.html">Kembali ke beranda</a>';
    form.replaceWith(ok);
    ok.querySelector("h2").focus();
  };

  // Memanggil fungsi database. Berhasil hanya kalau database membalas sukses; selain itu dilempar sebagai galat
  // (err.status = kode HTTP, err.message memuat kode galat dari fungsi: pendaftaran_ditutup, data_tidak_valid, dst.).
  // Gagal sebelum sampai ke database (tanpa internet): err.status kosong.
  const daftarkan = async (data) => {
    if (
      typeof SUPABASE_URL === "undefined" ||
      typeof SUPABASE_ANON_KEY === "undefined" ||
      String(SUPABASE_URL).includes("ISI_")
    ) {
      const err = new Error("supabase-config.js belum terbaca atau belum diisi");
      err.status = 0;
      throw err;
    }
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/daftar_kru`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });
    if (r.ok) return;
    const err = new Error(
      `${r.status} ${await r.text().catch(() => "")}`.trim(),
    );
    err.status = r.status;
    throw err;
  };

  const mulai = Date.now();
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = new FormData(form);
    // Kolom jebakan terisi (hanya robot yang mengisinya): dibuang diam-diam.
    // Namanya sengaja BUKAN "website"/"url": nama seperti itu diisi otomatis oleh browser dan pengelola kata sandi,
    // sehingga pendaftar sungguhan ikut terbuang. Kalau namanya diganti, ganti juga atribut name di daftar.html.
    if (f.get("catatan_admin")) {
      berhasil();
      return;
    }
    // Terkirim terlalu cepat: bisa robot, bisa juga isian otomatis browser. Jangan pura-pura berhasil, minta coba lagi.
    if (Date.now() - mulai < 3000) {
      say("Formulir terkirim terlalu cepat. Tekan Kirim sekali lagi.", false);
      return;
    }
    const wa = String(f.get("wa")).replace(/[\s.-]/g, "");
    if (!/^(\+62|62|0)8\d{7,12}$/.test(wa)) {
      say("Nomor WhatsApp belum benar. Tulis seperti 08123456789.", false);
      form.elements.wa.focus();
      return;
    }
    // Instagram boleh dikosongkan; tanda @ di depan dibuang
    const ig = String(f.get("ig") || "")
      .trim()
      .replace(/^@+/, "");
    if (ig && !/^[A-Za-z0-9._]{1,30}$/.test(ig)) {
      say(
        "Akun Instagram hanya boleh berisi huruf, angka, titik, dan garis bawah. Tulis seperti @akunmu, atau kosongkan.",
        false,
      );
      form.elements.ig.focus();
      return;
    }

    kirim.disabled = true;
    kirim.textContent = "Mengirim...";
    status.hidden = true;
    try {
      await daftarkan({
        p_nama: String(f.get("nama") || "").trim(),
        p_kelas: String(f.get("kelas") || "").trim(),
        p_wa: wa,
        p_instagram: ig,
        p_divisi: String(f.get("divisi") || ""),
      });
      berhasil();
      return;
    } catch (err) {
      const sebab = String((err && err.message) || "");
      if (err && err.status === undefined) {
        // Permintaan tidak sampai ke database
        say(
          "Pendaftaran belum terkirim. Periksa sambungan internet lalu coba lagi.",
          false,
        );
      } else if (sebab.includes("pendaftaran_ditutup")) {
        // Operator menutupnya setelah halaman ini dibuka: formulir hilang, kartu "Pendaftaran ditutup" tampil
        document.documentElement.classList.add("daftar-tutup");
      } else if (sebab.includes("terlalu_banyak_percobaan")) {
        say(
          "Terlalu banyak pendaftaran dari jaringan ini. Tunggu beberapa menit, lalu coba lagi.",
          false,
        );
      } else if (sebab.includes("data_tidak_valid")) {
        say(
          "Isian belum benar. Periksa nama, kelas, nomor WhatsApp, Instagram, dan divisi, lalu coba lagi.",
          false,
        );
      } else {
        // Sebab sebenarnya ada di Console browser (F12). Salah satu penyebab umum: pendaftaran-setup.sql belum dijalankan.
        console.error("Pendaftaran gagal:", sebab || err);
        say(
          "Pendaftaran belum bisa dikirim sekarang. Coba lagi nanti, atau hubungi kami lewat Instagram @man1skatv.",
          false,
        );
      }
    }
    kirim.disabled = false;
    kirim.textContent = "Kirim pendaftaran";
  });
})();