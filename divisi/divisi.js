// ===== Halaman divisi: daftar anggota + tautan ke divisi lain =====
// Pengganti ../anggota.js. Data diambil dari tabel "anggota"
// (kolom: id, nama, divisi, instagram, foto, urutan, nama_lengkap, kata_kata, fun_fact, galeri),
// pakai SUPABASE_URL dan SUPABASE_ANON_KEY dari ../supabase-config.js (dimuat sebelum file ini).
// Kartu anggota bisa diklik: muncul pop up profil (nama lengkap, Instagram, sampai 3 foto lain, kata-kata, fun fact)
// dan halaman di belakangnya mengabur. Kolom profil dibuat oleh anggota-setup.sql.
(() => {
  const tag = document.querySelector("script[data-divisi]");
  const key = tag && tag.dataset.divisi;
  const grid = document.getElementById("dv-grid");
  if (!key || !grid) return;
  const countEl = document.getElementById("dv-count");
  const lainEl = document.getElementById("dv-lain");

  // Daftar divisi. Kalau Divisi inti dihidupkan lagi, tambahkan:  inti: 'Divisi inti',
  const DIVISI = {
    reporter: "Reporter",
    wartawan: "Wartawan",
    cameraman: "Cameraman",
    editor: "Editor",
    layouter: "Layouter",
  };

  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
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
  const akunIg = (s) => (/^[A-Za-z0-9._]{1,30}$/.test(s || "") ? s : "");
  // Kata-kata yang diketik operator dengan tanda kutip sendiri tidak jadi dobel: tanda kutipnya dipasang oleh desain
  const tanpaKutip = (s) => bersih(s).replace(/^["“”„«»\s]+|["“”„«»\s]+$/g, "");
  // Foto lain untuk pop up: hanya alamat web, paling banyak 3
  const galeriDari = (r) =>
    (Array.isArray(r.galeri) ? r.galeri : [])
      .filter((u) => /^https?:\/\//.test(String(u)))
      .slice(0, 3);
  const KOSONG =
    '<p class="dv-kosong">Kata-kata dan fun fact anggota ini belum diisi.</p>';
  const IG =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>';
  const IKON_TUTUP =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

  // <dialog> dipakai untuk pop up (fokus terkunci di dalam, Esc menutup). Browser yang terlalu tua: kartu tetap tampil biasa.
  const bisaPopup =
    typeof HTMLDialogElement === "function" &&
    typeof HTMLDialogElement.prototype.showModal === "function";
  const kurangGerak = () =>
    matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Kalau navbar menempel di atas layar, judul diberi ruang supaya tidak tertutup.
  const nav = document.querySelector(".navbar");
  function clearNav() {
    if (!nav) return;
    const st = getComputedStyle(nav);
    const v =
      st.position === "fixed"
        ? Math.ceil((parseFloat(st.top) || 0) + nav.offsetHeight)
        : 0;
    document.documentElement.style.setProperty("--nav-clear", `${v}px`);
  }
  clearNav();
  window.addEventListener("resize", clearNav);
  window.addEventListener("load", clearNav);
  if (nav && "ResizeObserver" in window)
    new ResizeObserver(clearNav).observe(nav);

  // Tautan ke divisi lain
  if (lainEl) {
    lainEl.innerHTML =
      "<p>Divisi lain</p>" +
      Object.entries(DIVISI)
        .filter(([k]) => k !== key)
        .map(([k, l]) => `<a href="${k}.html">${l}</a>`)
        .join("");
  }

  // ----- Foto kegiatan di kepala halaman -----
  // Foto yang tidak ditemukan dibuang, sisanya merapat. Kalau semuanya gagal, badge ikon divisi tampil lagi.
  const jendela = document.querySelector(".dv-jendela");
  if (jendela) {
    const rapikan = () => {
      const n = jendela.querySelectorAll(".dv-jf").length;
      if (n) jendela.dataset.n = n;
      else jendela.remove();
    };
    jendela.querySelectorAll("img").forEach((img) => {
      const gagal = () => {
        img.closest(".dv-jf").remove();
        rapikan();
      };
      img.addEventListener("error", gagal);
      if (img.complete && img.naturalWidth === 0) gagal(); // gagal sebelum skrip ini jalan
    });
  }

  // ----- Kartu di daftar -----
  // Tombol .dv-buka menutupi seluruh kartu; link Instagram ada di atasnya, jadi tetap bisa diklik sendiri.
  function card(r, i) {
    const nama = esc(r.nama);
    const ini = esc(inisial(r.nama));
    const foto = r.foto
      ? `<figure class="dv-foto" data-ini="${ini}"><img src="${esc(r.foto)}" alt="Foto ${nama}" width="800" height="1000" loading="lazy" decoding="async"></figure>`
      : `<figure class="dv-foto is-kosong" aria-hidden="true">${ini}</figure>`;
    const akun = akunIg(r.instagram);
    const ig = akun
      ? `<a class="dv-ig" href="https://www.instagram.com/${esc(akun)}/" target="_blank" rel="noopener" aria-label="Instagram ${nama}"><i>${IG}</i><span>@${esc(akun)}</span></a>`
      : "";
    const buka = bisaPopup
      ? `<button type="button" class="dv-buka" aria-haspopup="dialog" aria-label="Lihat profil ${nama}"></button>`
      : "";
    return `<li class="dv-card${bisaPopup ? " dv-bisa" : ""}" data-n="${i}" style="--i:${i}"><div class="dv-frame">${foto}</div><h3 class="dv-nama">${nama}</h3>${buka}${ig}</li>`;
  }

  // ----- Pop up profil -----
  let daftar = [];
  let dlg = null;
  let pemicu = null; // kartu (li) yang diklik: tempat pop up tumbuh dan kembali
  let menutup = false;
  let mulaiKlik = null;

  function profil(r) {
    const nama = bersih(r.nama);
    const lengkap = bersih(r.nama_lengkap) || nama; // nama lengkap kosong: pakai nama di kartu
    const akun = akunIg(r.instagram);
    const kata = tanpaKutip(r.kata_kata);
    const fakta = bersih(r.fun_fact);
    const ini = esc(inisial(nama));
    const foto = r.foto
      ? `<figure class="dv-foto" data-ini="${ini}"><img src="${esc(r.foto)}" alt="Foto ${esc(lengkap)}"></figure>`
      : `<figure class="dv-foto is-kosong" aria-hidden="true">${ini}</figure>`;
    const ig = akun
      ? `<a class="dv-ig" href="https://www.instagram.com/${esc(akun)}/" target="_blank" rel="noopener" aria-label="Instagram ${esc(lengkap)}: @${esc(akun)}"><i>${IG}</i><span>@${esc(akun)}</span></a>`
      : "";
    // Foto lain berjajar paling atas, seperti deretan jendela lengkung; kata-kata dan fun fact di bawahnya
    const galeri = galeriDari(r);
    const n = galeri.length;
    const deret = n
      ? `<div class="dv-galeri" data-n="${n}">${galeri.map((u, i) => `<figure class="dv-gfoto"><img src="${esc(u)}" alt="Foto ${esc(lengkap)}, ${i + 1} dari ${n}" decoding="async"></figure>`).join("")}</div>`
      : "";
    const isi =
      deret +
        (kata
          ? `<blockquote class="dv-kata${kata.length > 110 ? " dv-panjang" : ""}"><p>${esc(kata)}</p></blockquote>`
          : "") +
        (fakta
          ? `<div class="dv-fakta"><h4>Fun fact</h4><p>${esc(fakta)}</p></div>`
          : "") || KOSONG;
    // Kiri: identitas (foto, nama, divisi, Instagram). Kanan: isi (foto lain, kata-kata, fun fact).
    return (
      `<button class="dv-tutup" type="button" aria-label="Tutup profil">${IKON_TUTUP}</button>` +
      `<div class="dv-gulir"><div class="dv-kiri"><div class="dv-kiri-isi"><div class="dv-frame">${foto}</div>` +
      `<div class="dv-pid"><h3 id="dv-modal-nama">${esc(lengkap)}</h3><p class="dv-pdivisi">Divisi ${esc(DIVISI[key] || key)}</p>${ig}</div></div></div>` +
      `<div class="dv-pisi${n ? " dv-ada-galeri" : ""}">${isi}</div></div>`
    );
  }

  // Pop up bergeser dan mengecil ke titik tengah foto kartu yang diklik (dipakai saat muncul dan saat menutup)
  function dariKartu(li, ke) {
    const sumber = li.querySelector(".dv-frame") || li;
    const dari = sumber.getBoundingClientRect();
    const skala = Math.min(0.9, Math.max(0.2, dari.width / ke.width));
    const dx = dari.left + dari.width / 2 - (ke.left + ke.width / 2);
    const dy = dari.top + dari.height / 2 - (ke.top + ke.height / 2);
    return `translate(${dx}px, ${dy}px) scale(${skala})`;
  }

  function bersihkan() {
    // Animasi tutup menahan keadaan akhirnya (opacity 0): dibuang supaya pop up berikutnya tampil normal
    dlg
      .querySelectorAll(".dv-kartu, .dv-latar")
      .forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
    document.documentElement.classList.remove("dv-kunci");
    menutup = false;
    const tombol = pemicu && pemicu.querySelector(".dv-buka");
    if (tombol && tombol.isConnected) tombol.focus({ preventScroll: true });
  }

  function tutup() {
    if (!dlg || !dlg.open || menutup) return;
    if (kurangGerak()) {
      dlg.close();
      return;
    }
    menutup = true;
    const kartuEl = dlg.querySelector(".dv-kartu");
    const latar = dlg.querySelector(".dv-latar");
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
  }

  function buatPopup() {
    dlg = document.createElement("dialog");
    dlg.className = "dv-modal";
    dlg.setAttribute("aria-labelledby", "dv-modal-nama");
    dlg.innerHTML = '<div class="dv-latar"></div><div class="dv-kartu"></div>';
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
        t === dlg || (t.classList && t.classList.contains("dv-latar"));
      const awal = mulaiKlik || e.target;
      mulaiKlik = null;
      if (e.target.closest(".dv-tutup") || (luar(e.target) && luar(awal)))
        tutup();
    });
  }

  function buka(r, li) {
    if (!r) return;
    if (!dlg) buatPopup();
    if (dlg.open) return;
    pemicu = li;
    const kartuEl = dlg.querySelector(".dv-kartu");
    kartuEl.innerHTML = profil(r);
    // Foto yang gagal dimuat diganti inisial, bingkainya tetap utuh
    const img = kartuEl.querySelector(".dv-foto img");
    if (img)
      img.addEventListener("error", () => {
        const f = img.closest(".dv-foto");
        f.classList.add("is-kosong");
        f.setAttribute("aria-hidden", "true");
        f.textContent = f.dataset.ini || "?";
      });
    // Foto lain yang gagal dimuat dibuang; sisanya merapat dan tetap sama lebar
    kartuEl.querySelectorAll(".dv-gfoto img").forEach((g) =>
      g.addEventListener("error", () => {
        const deret = g.closest(".dv-galeri");
        const pisi = deret.parentElement;
        g.closest(".dv-gfoto").remove();
        const sisa = deret.children.length;
        if (sisa) {
          deret.dataset.n = sisa;
          return;
        }
        deret.remove();
        pisi.classList.remove("dv-ada-galeri");
        if (!pisi.children.length) pisi.innerHTML = KOSONG;
      }),
    );
    document.documentElement.classList.add("dv-kunci");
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
  }

  grid.addEventListener("click", (e) => {
    const tombol = e.target.closest(".dv-buka");
    if (!tombol) return;
    const li = tombol.closest(".dv-card");
    buka(daftar[Number(li.dataset.n)], li);
  });

  // Foto lain mulai diunduh saat kartu disorot atau difokus, supaya sudah siap ketika pop up terbuka
  const diunduh = new Set();
  function siapkan(e) {
    const li = e.target.closest && e.target.closest(".dv-card");
    const r = li && daftar[Number(li.dataset.n)];
    if (!r) return;
    galeriDari(r).forEach((u) => {
      if (!diunduh.has(u)) {
        diunduh.add(u);
        new Image().src = u;
      }
    });
  }
  grid.addEventListener("pointerover", siapkan);
  grid.addEventListener("focusin", siapkan);

  function info(text) {
    grid.setAttribute("aria-busy", "false");
    grid.innerHTML = `<li class="dv-info">${esc(text)}</li>`;
    if (countEl) countEl.textContent = "";
  }

  // ----- Mengambil data -----
  // Dicoba dari yang paling lengkap. Kolom yang belum dibuat di database membuat Supabase membalas 400:
  // daftar anggota tetap tampil, pop up hanya berisi yang kolomnya sudah ada.
  const KOLOM = [
    "id,nama,instagram,foto,nama_lengkap,kata_kata,fun_fact,galeri",
    "id,nama,instagram,foto,nama_lengkap,kata_kata,fun_fact",
    "id,nama,instagram,foto",
  ];

  async function load() {
    if (
      typeof SUPABASE_URL === "undefined" ||
      typeof SUPABASE_ANON_KEY === "undefined"
    ) {
      throw new Error(
        "supabase-config.js tidak terbaca (harus berisi SUPABASE_URL dan SUPABASE_ANON_KEY).",
      );
    }
    // Kunci lama (JWT, diawali "eyJ") dikirim juga sebagai Authorization; kunci baru cukup lewat apikey.
    const headers = { apikey: SUPABASE_ANON_KEY };
    if (String(SUPABASE_ANON_KEY).startsWith("eyJ"))
      headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
    const ambil = async (kolom) => {
      const q = `select=${kolom}&divisi=eq.${encodeURIComponent(key)}&order=urutan.asc,nama.asc`;
      const res = await fetch(`${SUPABASE_URL}/rest/v1/anggota?${q}`, {
        headers,
      });
      if (res.ok) return res.json();
      const err = new Error(`Supabase membalas ${res.status}`);
      err.status = res.status;
      throw err;
    };
    for (let i = 0; ; i += 1) {
      try {
        return await ambil(KOLOM[i]);
      } catch (err) {
        if (err.status !== 400 || i === KOLOM.length - 1) throw err;
        console.warn(
          "Sebagian kolom profil (nama_lengkap, kata_kata, fun_fact, galeri) belum ada di database. Jalankan anggota-setup.sql yang terbaru di Supabase.",
          err.message,
        );
      }
    }
  }

  grid.setAttribute("aria-busy", "true");
  grid.innerHTML =
    '<li class="dv-card dv-sk" aria-hidden="true"><div class="dv-frame"><div class="dv-foto"></div></div></li>'.repeat(
      3,
    );

  load()
    .then((rows) => {
      if (!rows.length) {
        info("Belum ada anggota yang ditampilkan di divisi ini.");
        return;
      }
      daftar = rows;
      grid.innerHTML = rows.map(card).join("");
      grid.setAttribute("aria-busy", "false");
      if (countEl) countEl.textContent = `${rows.length} orang`;
      // Foto yang gagal dimuat diganti inisial, bingkainya tetap utuh
      grid.querySelectorAll(".dv-foto img").forEach((img) =>
        img.addEventListener("error", () => {
          const f = img.closest(".dv-foto");
          f.classList.add("is-kosong");
          f.setAttribute("aria-hidden", "true");
          f.textContent = f.dataset.ini || "?";
        }),
      );
    })
    .catch((err) => {
      console.error("Anggota divisi gagal dimuat:", err);
      info(
        "Daftar anggota belum bisa dimuat. Muat ulang halaman, atau coba lagi nanti.",
      );
    });
})();
