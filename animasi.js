// ===== Animasi tambahan MAN1SKA TV =====
// Dimuat otomatis oleh script.js (sama seperti search.js), jadi aktif di semua halaman tanpa menyalin tag.
// Pasangannya animasi.css. Isi berkas ini, dari atas ke bawah:
//  1. Mesin scroll + parallax hero (foto latar dan teks bergerak dengan kecepatan beda, dihaluskan)
//  2. Isi hero yang butuh JavaScript: pita berita dan tombol "magnet"
//  3. Judul bagian dipecah per kata, blok muncul menyapu/naik saat terlihat
//  4. Cincin lensa di latar bagian + parallax bagian lain
//  5. Kartu berita: miring mengikuti kursor, cahaya emas, gambar bergeser saat digeser
// Pengunjung yang memilih "kurangi gerakan" hanya mendapat isi statis (pita berita tetap terisi, tanpa gerak).
(() => {
  "use strict";
  if (window.__animasi) return;
  window.__animasi = true;

  const me = document.currentScript;
  const root = document.documentElement;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"]/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
    );
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ready = (fn) =>
    root.dataset.beritaReady
      ? fn()
      : document.addEventListener("berita:ready", fn, { once: true });

  // Halaman selain beranda tidak memasang <link> animasi.css, jadi dipasang di sini
  if (me && !$('link[href*="animasi.css"]')) {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = new URL("animasi.css", me.src).href;
    document.head.append(css);
  }

  // ==========================================================
  // 1. Mesin scroll
  // ==========================================================
  const hero = $("#home.hero");
  const heroText = hero && $(".hero-text", hero);
  const bar = document.createElement("div");
  bar.className = "scroll-progress";
  bar.setAttribute("aria-hidden", "true");
  document.body.append(bar);
  const navbar = $(".navbar");

  let heroH = hero ? hero.offsetHeight : 0;
  let heroOn = !!hero;
  const cur = { y: scrollY }; // posisi scroll yang sedang ditampilkan (dihaluskan)
  const tgt = { y: scrollY }; // posisi scroll sebenarnya (tujuan)
  let raf = 0;
  let last = 0;

  // Tiap lapisan hero punya data-speed (geser vertikal saat scroll; positif = tertinggal/jauh, negatif = dekat).
  // Saat ini hanya foto latar (.hero-photo) yang memakainya.
  const layers =
    hero && !reduce
      ? $$("[data-speed]", hero).map((el) => ({
          el,
          s: parseFloat(el.dataset.speed) || 0,
        }))
      : [];

  // Elemen di bagian lain yang bergeser pelan saat di-scroll: Map elemen -> { f: kekuatan, base: posisi tengah di halaman, on: terlihat }
  const par = new Map();
  const parIO =
    "IntersectionObserver" in window
      ? new IntersectionObserver(
          (es) =>
            es.forEach((e) => {
              const p = par.get(e.target);
              if (p) p.on = e.isIntersecting;
            }),
          { rootMargin: "30% 0px" },
        )
      : null;
  const addPar = (el, f) => {
    if (!parIO) return;
    par.set(el, { f, base: 0, on: false });
    parIO.observe(el);
  };
  const measure = () => {
    par.forEach((p, el) => {
      const keep = el.style.transform;
      el.style.transform = "";
      const r = el.getBoundingClientRect();
      p.base = r.top + scrollY + r.height / 2;
      el.style.transform = keep;
    });
    heroH = hero ? hero.offsetHeight : 0;
  };

  const paintHero = () => {
    const y = cur.y;
    const p = heroH ? clamp(y / heroH, 0, 1) : 0;
    layers.forEach((l) => {
      l.el.style.transform = `translate3d(0, ${(y * l.s).toFixed(1)}px, 0)`;
    });
    // Teks naik sedikit lebih cepat dari halaman, mengecil tipis, lalu memudar (kesan menjauh)
    if (heroText && !reduce) {
      heroText.style.transform = `translate3d(0, ${(-y * 0.22).toFixed(1)}px, 0) scale(${(1 - p * 0.05).toFixed(4)})`;
      heroText.style.opacity = clamp(1 - p * 1.5, 0, 1).toFixed(3);
    }
  };
  const paintPar = () => {
    par.forEach((p, el) => {
      if (!p.on) return;
      el.style.transform = `translate3d(0, ${((cur.y + innerHeight / 2 - p.base) * p.f).toFixed(1)}px, 0)`;
    });
  };

  const frame = (t) => {
    raf = 0;
    const dt = Math.min(48, t - last || 16);
    last = t;
    const ky = 1 - Math.exp(-dt / 110); // makin kecil angka 110, makin cepat menyusul scroll
    cur.y += (tgt.y - cur.y) * ky;
    if (heroOn) paintHero();
    paintPar();
    if (Math.abs(tgt.y - cur.y) > 0.2) {
      raf = requestAnimationFrame(frame);
    } else {
      cur.y = tgt.y;
    }
  };
  const kick = () => {
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };

  const onScroll = () => {
    tgt.y = scrollY;
    const max = root.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? clamp(scrollY / max, 0, 1).toFixed(4) : 0})`;
    if (navbar) navbar.classList.toggle("scrolled", scrollY > 12);
    if (!reduce) kick();
  };
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // Hero di luar layar: tidak perlu digambar ulang tiap frame
  if (hero && "IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => {
      heroOn = e.isIntersecting;
      if (heroOn) kick();
    }).observe(hero);
  }

  // Ukuran berubah (layar diputar, font/gambar selesai dimuat): hitung ulang posisi dasar
  let mt = 0;
  const remeasure = () => {
    clearTimeout(mt);
    mt = setTimeout(() => {
      measure();
      kick();
    }, 150);
  };
  addEventListener("resize", remeasure);
  addEventListener("load", remeasure);
  if ("ResizeObserver" in window)
    new ResizeObserver(remeasure).observe(document.body);

  // ==========================================================
  // 2. Isi hero yang butuh JavaScript
  // ==========================================================
  if (hero) {
    // Tombol ajakan tertarik pelan ke arah kursor
    const cta = $(".hero .cta");
    if (cta && fine && !reduce) {
      cta.addEventListener("pointermove", (e) => {
        const r = cta.getBoundingClientRect();
        cta.style.translate = `${((e.clientX - (r.left + r.width / 2)) * 0.2).toFixed(1)}px ${((e.clientY - (r.top + r.height / 2)) * 0.3).toFixed(1)}px`;
      });
      cta.addEventListener("pointerleave", () => {
        cta.style.translate = "";
      });
    }

    // Pita berita: diisi dari kartu berita yang sudah dibuat berita-live.js (tanpa permintaan jaringan tambahan)
    const inner = $("#tk-inner");
    const fill = () => {
      if (!inner) return;
      const heads = $$("#news-track .news-card")
        .map((a) => {
          const h = $("h3", a);
          return {
            href: a.getAttribute("href"),
            text: h ? h.textContent.trim() : "",
          };
        })
        .filter((x) => x.text);

      // Slogan dulu, lalu judul-judul terbaru (bisa diklik)
      const items = [
        { text: "Bukan sekadar berita, tapi cerita kita." },
        ...heads.slice(0, 6),
      ];
      const make = () =>
        items
          .map((i) =>
            i.href
              ? `<a class="tk-item" href="${esc(i.href)}">${esc(i.text)}</a>`
              : `<span class="tk-item">${esc(i.text)}</span>`,
          )
          .join("");
      const build = () => {
        inner.classList.remove("run");
        inner.innerHTML = `<div class="tk-run">${make()}</div>`;
        const run = inner.firstElementChild;
        if (reduce) return;
        for (let n = 0; run.scrollWidth < innerWidth * 1.2 && n < 6; n++)
          run.insertAdjacentHTML("beforeend", make());
        const copy = run.cloneNode(true);
        copy.setAttribute("aria-hidden", "true");
        $$("a", copy).forEach((a) => {
          a.tabIndex = -1;
        });
        inner.append(copy);
        inner.style.setProperty(
          "--tk-dur",
          `${Math.max(24, run.scrollWidth / 60).toFixed(1)}s`,
        ); // 60 = kecepatan (px per detik)
        inner.classList.add("run");
      };
      build();
      let tw = innerWidth;
      let tt = 0;
      addEventListener("resize", () => {
        clearTimeout(tt);
        tt = setTimeout(() => {
          if (innerWidth > tw * 1.15) {
            build();
          }
          tw = Math.max(tw, innerWidth);
        }, 300);
      });
    };
    ready(fill);
  }

  // ==========================================================
  // 3. Judul bagian dan blok yang muncul saat terlihat
  // ==========================================================
  if (!reduce && "IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        let n = 0;
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          const el = en.target;
          io.unobserve(el);
          el.style.setProperty("--d", `${Math.min(n++, 6) * 0.09}s`);
          el.classList.add("rv-on");
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" },
    );

    // Judul h2 (yang isinya teks biasa) dipecah per kata
    $$("section h2").forEach((h) => {
      if (h.children.length || !h.textContent.trim()) return;
      h.innerHTML = h.textContent
        .trim()
        .split(/\s+/)
        .map(
          (w, i) =>
            `<span class="sw"><span class="sw-in" style="--i:${i}">${esc(w)}</span></span>`,
        )
        .join(" ");
      h.classList.add("rv-h");
      io.observe(h);
    });

    // [pemilih, gaya]: up = naik halus, wipe = tersapu dari kiri, wipe-up = tersapu dari bawah
    const REVEAL = [
      [".lead", "up"],
      [".about-text h3", "up"],
      [".about-text p:not(.slogan)", "up"],
      [".news-actions", "up"],
      [".news-note", "up"],
      [".about-img", "wipe"],
      [".contact .info li", "up"],
      [".contact .map", "wipe-up"],
      ["#contact-form", "up"],
      ["footer .footer-brand", "up"],
      ["footer .footer-col", "up"],
    ];
    // Blok yang menyapu awalnya terpotong hampir total, jadi rasio terlihatnya selalu kecil: pakai pengamat sendiri
    // yang cukup melihat "sudah masuk layar" (threshold 0) dan baru jalan setelah blok naik sedikit dari tepi bawah.
    const ioWipe = new IntersectionObserver(
      (entries) =>
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          ioWipe.unobserve(en.target);
          en.target.classList.add("rv-on");
        }),
      { threshold: 0, rootMargin: "0px 0px -14% 0px" },
    );
    REVEAL.forEach(([sel, kind]) =>
      $$(sel).forEach((el) => {
        el.classList.add(kind === "up" ? "rv" : `rv-${kind}`);
        (kind === "up" ? io : ioWipe).observe(el);
      }),
    );
  }

  // ==========================================================
  // 4. Cincin lensa di latar bagian + parallax bagian lain
  // ==========================================================
  const RING =
    '<svg viewBox="0 0 400 400" fill="none" stroke="currentColor" stroke-linecap="round" aria-hidden="true">' +
    '<circle cx="200" cy="200" r="196" stroke-width="1.5" stroke-dasharray="2 10"/>' +
    '<circle cx="200" cy="200" r="150" stroke-width="1"/>' +
    '<circle cx="200" cy="200" r="104" stroke-width="2" stroke-dasharray="40 14"/>' +
    '<path d="M200 6v26M200 368v26M6 200h26M368 200h26" stroke-width="2"/></svg>';
  [
    [".about", 0.18],
    [".divisi", -0.12],
    [".contact", 0.2],
  ].forEach(([sel, f]) => {
    const sec = $(sel);
    if (!sec) return;
    sec.classList.add("has-deco");
    const deco = document.createElement("div");
    deco.className = "deco";
    deco.setAttribute("aria-hidden", "true");
    deco.innerHTML = `<div class="ring">${RING}</div>`;
    sec.prepend(deco);
    if (!reduce) addPar($(".ring", deco), f);
  });
  if (!reduce) {
    const aboutImg = $(".about-img");
    if (aboutImg) addPar(aboutImg, 0.05);
    measure();
    kick();
  }

  // ==========================================================
  // 5. Kartu: miring + cahaya mengikuti kursor, gambar bergeser saat daftar digeser
  // ==========================================================
  if (fine && !reduce) {
    const bind = (box, sel, tilt) => {
      if (!box) return;
      let pending = 0;
      let ev = null;
      box.addEventListener("pointermove", (e) => {
        if (e.pointerType !== "mouse") return;
        ev = e;
        if (pending) return;
        pending = requestAnimationFrame(() => {
          pending = 0;
          const c = ev.target.closest && ev.target.closest(sel);
          if (!c || !box.contains(c)) return;
          const r = c.getBoundingClientRect();
          const px = (ev.clientX - r.left) / r.width;
          const py = (ev.clientY - r.top) / r.height;
          c.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
          c.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
          if (tilt) {
            c.style.setProperty(
              "--ry",
              `${((px - 0.5) * 2 * tilt).toFixed(2)}deg`,
            );
            c.style.setProperty(
              "--rx",
              `${(-(py - 0.5) * 2 * tilt).toFixed(2)}deg`,
            );
          }
        });
      });
      box.addEventListener("pointerout", (e) => {
        const c = e.target.closest && e.target.closest(sel);
        if (c && !c.contains(e.relatedTarget))
          ["--rx", "--ry"].forEach((v) => c.style.removeProperty(v));
      });
    };
    bind($("#news-track"), ".news-card", 5); // 5 = kemiringan maksimum (derajat)
    bind($("#program-list"), ".program-card", 0);
  }

  const track = $("#news-track");
  if (track && !reduce) {
    let t = 0;
    const shift = () => {
      t = 0;
      const tr = track.getBoundingClientRect();
      const mid = tr.left + tr.width / 2;
      $$(".news-card", track).forEach((c) => {
        const r = c.getBoundingClientRect();
        c.style.setProperty(
          "--ix",
          `${((-(r.left + r.width / 2 - mid) / tr.width) * 7).toFixed(2)}%`,
        );
      });
    };
    const queue = () => {
      if (!t) t = requestAnimationFrame(shift);
    };
    track.addEventListener("scroll", queue, { passive: true });
    addEventListener("resize", queue);
    new MutationObserver(queue).observe(track, { childList: true });
    shift();
  }
})();