// ===== Navbar kapsul MAN1SKA TV =====
// Dimuat oleh script.js (sama seperti search.js dan animasi.js), jadi aktif di semua halaman tanpa menyalin tag.
// Tugasnya dua:
//  1. Memasang navbar.css di halaman yang belum punya <link>-nya (halaman divisi, portal, baca berita, dst.).
//     Di index.html <link>-nya sudah ada, jadi bagian ini di sana tidak melakukan apa-apa.
//  2. Tombol Kembali (halaman divisi, berita, program): di layar sempit CSS menyembunyikan tulisannya dan tinggal
//     lingkaran dengan panah. Di sini tombolnya diberi aria-label dan title supaya tetap punya nama, dan diberi
//     panah kalau halamannya belum punya ikon.
//  3. Menggerakkan penanda emas di menu desktop: satu garis yang meluncur ke menu yang bagiannya sedang dibaca
//     (menu yang diberi aria-current oleh script.js). Di layar sempit penanda disembunyikan CSS.
// Halaman tanpa menu (detail program: hanya logo dan tombol Kembali) tidak terpengaruh.
(() => {
  // Saklar: false = penanda hanya mengikuti bagian yang sedang dibaca; menu yang disorot kursor cukup berubah hijau.
  // true = penanda juga pindah sementara ke menu yang disorot kursor atau difokus keyboard, lalu kembali.
  const IKUT_KURSOR = false;

  const me = document.currentScript;
  if (me && !document.querySelector('link[href*="navbar.css"]')) {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = new URL("navbar.css", me.src).href;
    document.head.append(css);
  }

  const init = () => {
    const kembali = document.querySelector(".navbar .back-btn");
    if (kembali) {
      const nama = kembali.textContent.replace(/\s+/g, " ").trim();
      if (nama && !kembali.hasAttribute("aria-label")) {
        kembali.setAttribute("aria-label", nama);
        kembali.title = nama;
      }
      if (!kembali.querySelector("svg, i[data-feather], img")) {
        kembali.insertAdjacentHTML(
          "afterbegin",
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>',
        );
      }
    }

    const menu = document.querySelector(".navbar-nav");
    if (!menu || !menu.querySelector("a")) return;

    const marker = document.createElement("span");
    marker.className = "nav-marker";
    marker.setAttribute("aria-hidden", "true");
    menu.append(marker);
    menu.classList.toggle("nav-follow", IKUT_KURSOR); // dibaca navbar.css untuk aturan warna menu

    const current = () =>
      menu.querySelector('a[aria-current="true"], a[aria-current="page"]');
    let hot = null; // menu yang sedang disorot kursor atau difokus keyboard (hanya dipakai kalau IKUT_KURSOR)

    // Letakkan penanda di bawah tulisan menu (padding kiri-kanan menu tidak ikut digaris).
    // instant = tanpa meluncur: dipakai saat penanda baru muncul atau ukuran menu berubah.
    const place = (instant) => {
      if (getComputedStyle(marker).display === "none") return; // layar sempit: menunya kartu, tanpa penanda
      const link = hot || current();
      if (!link) {
        marker.classList.remove("on");
        return;
      }
      const cs = getComputedStyle(link);
      const padL = parseFloat(cs.paddingLeft) || 0;
      const padR = parseFloat(cs.paddingRight) || 0;
      const m = menu.getBoundingClientRect();
      const l = link.getBoundingClientRect();
      const snap = instant || !marker.classList.contains("on");
      if (snap) marker.classList.add("snap");
      marker.style.setProperty(
        "--mx",
        `${(l.left - m.left + padL).toFixed(1)}px`,
      );
      marker.style.setProperty(
        "--mw",
        `${Math.max(0, l.width - padL - padR).toFixed(1)}px`,
      );
      marker.classList.add("on");
      if (snap) {
        void marker.offsetWidth;
        marker.classList.remove("snap");
      }
    };

    if (IKUT_KURSOR) {
      menu.addEventListener("pointerover", (e) => {
        if (e.pointerType === "touch") return; // di layar sentuh ketukan langsung pindah halaman
        const a = e.target.closest("a");
        if (a && a !== hot) {
          hot = a;
          place();
        }
      });
      menu.addEventListener("pointerleave", () => {
        hot = null;
        place();
      });
      // Keyboard: hanya fokus yang terlihat (Tab). Fokus bekas klik mouse tidak menahan penanda.
      menu.addEventListener("focusin", (e) => {
        if (e.target.matches && e.target.matches(":focus-visible")) {
          hot = e.target;
          place();
        }
      });
      menu.addEventListener("focusout", (e) => {
        if (!menu.contains(e.relatedTarget)) {
          hot = null;
          place();
        }
      });
    }

    // Bagian yang sedang dibaca berganti (script.js memindahkan aria-current saat halaman digulir)
    new MutationObserver(() => place()).observe(menu, {
      attributes: true,
      attributeFilter: ["aria-current"],
      subtree: true,
    });

    // Lebar menu berubah (layar diputar, font Barlow selesai dimuat, pindah antara desktop dan HP): hitung ulang
    if ("ResizeObserver" in window)
      new ResizeObserver(() => place(true)).observe(menu);
    if (document.fonts && document.fonts.ready)
      document.fonts.ready.then(() => place(true));
    place(true);
  };

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", init);
  else init();
})();
