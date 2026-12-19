// ===== Anggota divisi MAN1SKA TV =====
// Dipasang di halaman divisi dengan SATU baris (sebelum </body>):
//   <script defer src="../anggota.js" data-divisi="reporter"></script>
// data-divisi: reporter | wartawan | cameraman | editor | layouter | inti
// Skrip ini membuat bagian "Anggota" di atas footer, memuat anggota.css dan supabase-config.js sendiri,
// lalu mengisi foto, nama, dan Instagram dari tabel "anggota" (diisi lewat panel operator, tombol "Anggota").
// Kartu anggota bisa diklik: muncul pop up profil (nama lengkap, Instagram, kata-kata, fun fact)
// dengan latar yang mengabur. Isinya dari kolom nama_lengkap, kata_kata, fun_fact, dan galeri (lihat anggota-setup.sql).
(() => {
  const me = document.currentScript;
  if (!me || document.querySelector("#anggota")) return;

  const DIVISI = [
    "inti",
    "reporter",
    "wartawan",
    "cameraman",
    "editor",
    "layouter",
  ];
  const berkas = (location.pathname.split("/").pop() || "")
    .replace(/\.html?$/i, "")
    .toLowerCase();
  const divisi =
    me.dataset.divisi || (berkas === "cameramen" ? "cameraman" : berkas);
  if (!DIVISI.includes(divisi)) {
    console.warn(
      `anggota.js: nama divisi "${divisi}" tidak dikenal. Isi atribut data-divisi pada tag <script>.`,
    );
    return;
  }
  const NAMA_DIVISI = `Divisi ${divisi.charAt(0).toUpperCase()}${divisi.slice(1)}`;

  const root = new URL(".", me.src); // folder utama web
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"]/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
    );
  const bersih = (s) => String(s ?? "").trim();
  const inisial = (nama) =>
    String(nama || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((k) => k[0])
      .join("")
      .toUpperCase();
  const spanInisial = (nama) =>
    `<span class="kru-inisial" aria-hidden="true">${esc(inisial(nama))}</span>`;
  const svg = (isi, lebar = 2) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${lebar}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${isi}</svg>`;
  const IG = svg(
    '<rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/>',
  );
  const IKON_TUTUP = svg(
    '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    2.4,
  );
  const IKON_FAKTA = svg(
    '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  );
  const akunIg = (s) => (/^[A-Za-z0-9._]{1,30}$/.test(s || "") ? s : "");
  // Kata-kata yang diketik operator dengan tanda kutip sendiri tidak jadi dobel, karena tanda kutipnya dipasang oleh CSS
  const tanpaKutip = (s) => bersih(s).replace(/^["“”„«»\s]+|["“”„«»\s]+$/g, "");

  // <dialog> dipakai untuk pop up (fokus terkunci di dalam, Esc menutup). Browser yang terlalu tua: kartu tetap tampil biasa.
  const bisaPopup =
    typeof HTMLDialogElement === "function" &&
    typeof HTMLDialogElement.prototype.showModal === "function";
  const kurangGerak = () =>
    matchMedia("(prefers-reduced-motion: reduce)").matches;

  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = new URL("anggota.css", root).href;
  document.head.append(css);

  const bagian = document.createElement("section");
  bagian.className = "anggota";
  bagian.id = "anggota";
  bagian.innerHTML =
    '<h2>Anggota</h2><div class="kru-isi" aria-live="polite"><p class="kru-info">Memuat anggota...</p></div>';
  const footer = document.querySelector("footer");
  if (footer) footer.before(bagian);
  else document.body.append(bagian);
  const isi = bagian.querySelector(".kru-isi");
  const catatan = (teks) => {
    isi.innerHTML = `<p class="kru-info">${teks}</p>`;
  };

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
        s.src = new URL("supabase-config.js", root).href;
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

  // ----- Kartu di daftar -----
  // Tombol .kru-buka menutupi seluruh kartu (foto dan label nama), kecuali link Instagram yang tetap bisa diklik sendiri.
  const kartu = (r, i) => {
    const akun = akunIg(r.instagram);
    const foto = r.foto
      ? `<img src="${esc(r.foto)}" alt="Foto ${esc(r.nama)}" loading="lazy">`
      : spanInisial(r.nama);
    return (
      `<li class="kru" data-n="${i}" style="--i:${i % 5}"><div class="kru-foto">${foto}</div><div class="kru-nama"><h3>${esc(r.nama)}</h3></div>` +
      (bisaPopup
        ? `<button type="button" class="kru-buka" aria-haspopup="dialog" aria-label="Lihat profil ${esc(r.nama)}"></button>`
        : "") +
      (akun
        ? `<a class="kru-ig" href="https://www.instagram.com/${esc(akun)}/" target="_blank" rel="noopener" aria-label="Instagram ${esc(r.nama)}: @${esc(akun)}">${IG}<span>@${esc(akun)}</span></a>`
        : "") +
      "</li>"
    );
  };

  // ----- Pop up profil -----
  let daftar = [];
  let dlg = null;
  let pemicu = null; // kartu (li) yang diklik: tempat pop up tumbuh dan kembali
  let menutup = false;
  let mulaiKlik = null;

  const profil = (r) => {
    const nama = bersih(r.nama);
    const lengkap = bersih(r.nama_lengkap) || nama; // nama lengkap kosong: pakai nama di kartu
    const akun = akunIg(r.instagram);
    const kata = tanpaKutip(r.kata_kata);
    const fakta = bersih(r.fun_fact);
    const foto = r.foto
      ? `<img src="${esc(r.foto)}" alt="Foto ${esc(lengkap)}">`
      : spanInisial(nama);
    // Sampai 3 foto lain (kolom galeri, array alamat foto). Hanya alamat http(s) yang dipakai.
    const galeri = (Array.isArray(r.galeri) ? r.galeri : [])
      .filter((u) => /^https?:\/\//i.test(u))
      .slice(0, 3);
    const deret = galeri.length
      ? `<div class="kru-galeri" data-n="${galeri.length}">${galeri
          .map(
            (u, i) =>
              `<img src="${esc(u)}" alt="Foto ${esc(lengkap)} ${i + 1}" loading="lazy">`,
          )
          .join("")}</div>`
      : "";
    const badan =
      deret +
        (kata
          ? `<blockquote class="kru-kata"><p>${esc(kata)}</p></blockquote>`
          : "") +
        (fakta
          ? `<div class="kru-fakta"><span class="kru-fakta-ikon">${IKON_FAKTA}</span><div><h4>Fun fact</h4><p>${esc(fakta)}</p></div></div>`
          : "") ||
      '<p class="kru-kosong">Kata-kata dan fun fact anggota ini belum diisi.</p>';
    return (
      `<button class="kru-tutup" type="button" aria-label="Tutup profil">${IKON_TUTUP}</button>` +
      `<div class="kru-gulir"><div class="kru-pfoto">${foto}</div>` +
      `<div class="kru-phead"><div class="kru-pnama"><p class="kru-pdivisi">${esc(NAMA_DIVISI)}</p><h3 id="kru-modal-nama">${esc(lengkap)}</h3></div>` +
      (akun
        ? `<a class="kru-ig" href="https://www.instagram.com/${esc(akun)}/" target="_blank" rel="noopener" aria-label="Instagram ${esc(lengkap)}: @${esc(akun)}">${IG}<span>@${esc(akun)}</span></a>`
        : "") +
      `</div><div class="kru-pbody">${badan}</div></div>`
    );
  };

  // Pop up bergeser dan mengecil ke titik tengah kartu yang diklik (dipakai saat muncul dan saat menutup)
  const dariKartu = (kartuEl, ke) => {
    const dari = kartuEl.getBoundingClientRect();
    const skala = Math.min(0.9, Math.max(0.2, dari.width / ke.width));
    const dx = dari.left + dari.width / 2 - (ke.left + ke.width / 2);
    const dy = dari.top + dari.height / 2 - (ke.top + ke.height / 2);
    return `translate(${dx}px, ${dy}px) scale(${skala})`;
  };

  const bersihkan = () => {
    // Animasi tutup menahan keadaan akhirnya (opacity 0): dibuang supaya pop up berikutnya tampil normal
    dlg
      .querySelectorAll(".kru-kartu, .kru-latar")
      .forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
    document.documentElement.classList.remove("kru-kunci");
    menutup = false;
    const tombol = pemicu && pemicu.querySelector(".kru-buka");
    if (tombol && tombol.isConnected) tombol.focus({ preventScroll: true });
  };

  const tutup = () => {
    if (!dlg || !dlg.open || menutup) return;
    if (kurangGerak()) {
      dlg.close();
      return;
    }
    menutup = true;
    const kartuEl = dlg.querySelector(".kru-kartu");
    const latar = dlg.querySelector(".kru-latar");
    const akhir =
      pemicu && pemicu.isConnected
        ? dariKartu(pemicu, kartuEl.getBoundingClientRect())
        : "translateY(1.5rem) scale(0.9)";
    const anim = [
      kartuEl.animate(
        [
          { transform: "none", opacity: 1 },
          { opacity: 1, offset: 0.55 },
          { transform: akhir, opacity: 0 },
        ],
        {
          duration: 340,
          easing: "cubic-bezier(0.5, 0, 0.75, 0)",
          fill: "forwards",
        },
      ),
      latar.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 340,
        easing: "ease-in",
        fill: "forwards",
      }),
    ];
    Promise.allSettled(anim.map((a) => a.finished)).then(() => {
      if (dlg.open) dlg.close();
    });
  };

  const buatPopup = () => {
    dlg = document.createElement("dialog");
    dlg.className = "kru-modal";
    dlg.setAttribute("aria-labelledby", "kru-modal-nama");
    dlg.innerHTML =
      '<div class="kru-latar"></div><div class="kru-kartu"></div>';
    document.body.append(dlg);
    dlg.addEventListener("cancel", (e) => {
      e.preventDefault();
      tutup();
    }); // Esc: tutup dengan animasi
    dlg.addEventListener("close", bersihkan);
    dlg.addEventListener("keydown", (e) => {
      if (e.key === "/") e.stopPropagation();
    }); // pintasan cari ("/") tidak ikut jalan di belakang pop up
    // Klik di area redup menutup pop up. Seretan yang berawal di dalam kartu (memilih teks) dan berakhir di luar tidak ikut menutup.
    dlg.addEventListener("pointerdown", (e) => {
      mulaiKlik = e.target;
    });
    dlg.addEventListener("click", (e) => {
      const luar = (t) =>
        t === dlg || (t.classList && t.classList.contains("kru-latar"));
      const awal = mulaiKlik || e.target;
      mulaiKlik = null;
      if (e.target.closest(".kru-tutup") || (luar(e.target) && luar(awal)))
        tutup();
    });
  };

  const buka = (r, li) => {
    if (!r) return;
    if (!dlg) buatPopup();
    if (dlg.open) return;
    pemicu = li;
    const kartuEl = dlg.querySelector(".kru-kartu");
    kartuEl.innerHTML = profil(r);
    // Foto galeri yang gagal dimuat dibuang; kalau semuanya gagal, deretannya ikut hilang
    kartuEl.querySelectorAll(".kru-galeri img").forEach((g) =>
      g.addEventListener("error", () => {
        const wadah = g.parentElement;
        g.remove();
        if (!wadah.children.length) wadah.remove();
      }),
    );
    const img = kartuEl.querySelector(".kru-pfoto img");
    if (img)
      img.addEventListener("error", () => {
        img.parentElement.innerHTML = spanInisial(r.nama);
      });
    document.documentElement.classList.add("kru-kunci");
    dlg.showModal();
    if (kurangGerak()) return;
    kartuEl.animate(
      [
        {
          transform: dariKartu(li, kartuEl.getBoundingClientRect()),
          opacity: 0,
        },
        { opacity: 1, offset: 0.25 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 560, easing: "cubic-bezier(0.2, 0.9, 0.3, 1.1)" },
    );
  };

  const tampil = (rows) => {
    if (!rows.length) {
      catatan("Foto anggota divisi ini belum diunggah. Nantikan, ya.");
      return;
    }
    daftar = rows;
    isi.innerHTML = `<ul class="kru-grid">${rows.map(kartu).join("")}</ul>`;
    const grid = isi.firstElementChild;

    grid.addEventListener("click", (e) => {
      const tombol = e.target.closest(".kru-buka");
      if (!tombol) return;
      const li = tombol.closest(".kru");
      buka(daftar[Number(li.dataset.n)], li);
    });

    // Foto yang gagal dimuat diganti inisial nama
    grid.querySelectorAll("img").forEach((img) => {
      const nama = img.closest(".kru").querySelector("h3").textContent;
      img.addEventListener("error", () => {
        img.parentElement.innerHTML = spanInisial(nama);
      });
    });

    // Label nama "tayang" seperti grafis di layar TV saat kartunya terlihat
    if (!("IntersectionObserver" in window) || kurangGerak()) return;
    grid.classList.add("anim");
    const io = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (!e.isIntersecting) return;
          io.unobserve(e.target);
          e.target.classList.add("tayang");
        }),
      { threshold: 0.35 },
    );
    grid.querySelectorAll(".kru").forEach((li) => io.observe(li));
  };

  // ----- Mengambil data -----
  const KOLOM = "nama,instagram,foto";
  const KOLOM_PROFIL = "nama_lengkap,kata_kata,fun_fact,galeri";
  const ambil = async (kolom) => {
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/anggota?select=${kolom}&divisi=eq.${divisi}&order=urutan.asc,nama.asc`,
      { headers: { apikey: SUPABASE_ANON_KEY } },
    );
    if (r.ok) return r.json();
    const err = new Error(
      `${r.status} ${await r.text().catch(() => "")}`.trim(),
    );
    err.status = r.status;
    throw err;
  };

  // Ajakan bergabung di bawah daftar anggota: membuka halaman pendaftaran (daftar.html) dengan divisi ini sudah terpilih
  if (divisi !== "inti") {
    const href = `${new URL("daftar.html", root).href}?divisi=${divisi}`;
    bagian.insertAdjacentHTML(
      "beforeend",
      `<div class="kru-gabung"><p>Mau bergabung di ${esc(NAMA_DIVISI)}?</p><a class="btn gold with-icon cta" href="${esc(href)}">Daftar ke divisi ini${svg('<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>', 2.2)}</a></div>`,
    );
  }

  config()
    .then(() =>
      ambil(`${KOLOM},${KOLOM_PROFIL}`).catch((err) => {
        if (err.status !== 400) throw err;
        // Kolom profil belum dibuat di database: daftar anggota tetap tampil, pop up hanya berisi nama dan Instagram
        console.warn(
          "Kolom profil (nama_lengkap, kata_kata, fun_fact) belum ada di database. Jalankan anggota-setup.sql yang terbaru di Supabase.",
          err.message,
        );
        return ambil(KOLOM);
      }),
    )
    .then(tampil)
    .catch((err) => {
      // Sebab sebenarnya ditulis di Console browser (F12)
      console.error("Gagal memuat anggota:", err.message || err);
      catatan(
        "Daftar anggota belum bisa dimuat. Coba muat ulang halaman ini sebentar lagi.",
      );
    });
})();
