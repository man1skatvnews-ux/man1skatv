// ===== Panel operator: anggota divisi (bagian dari index.html, daftarnya terpisah dari berita) =====
// Dimuat setelah admin.js: login dan sambungan Supabase diurus admin.js.
// Tabel "anggota" dan bucket foto "anggota" dibuat oleh anggota-setup.sql.
(() => {
  const sb = window.operatorSb;
  if (!sb) return; // Supabase belum siap; pesannya sudah ditampilkan admin.js
  const $ = (s) => document.querySelector(s);
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"]/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
    );
  const say = (el, text, ok) => {
    el.textContent = text;
    el.className = `msg ${ok ? "ok" : "err"}`;
  };
  const form = $("#member"),
    list = $("#member-list"),
    tabsEl = $("#member-tabs");
  const msg = $("#member-msg"),
    listMsg = $("#member-list-msg");
  const frame = $("#frame"),
    prevImg = $("#photo-prev"),
    emptyTx = $("#photo-empty"),
    dragHint = $("#drag-hint");
  const editor = $("#editor"),
    editBadge = $("#member-badge");

  const IC = {
    edit: '<path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>',
    trash:
      '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    inbox:
      '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  };
  const ico = (n) =>
    `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;

  // Daftar divisi. Kalau Divisi inti dihidupkan lagi, tambahkan:  inti: 'Divisi inti',
  const DIVISI = {
    reporter: "Reporter",
    wartawan: "Wartawan",
    cameraman: "Cameraman",
    editor: "Editor",
    layouter: "Layouter",
  };
  const BUCKET = "anggota";
  form.divisi.innerHTML = Object.entries(DIVISI)
    .map(([k, l]) => `<option value="${k}">${l}</option>`)
    .join("");

  let rows = [],
    editing = null,
    shown = null,
    filter = "semua";
  let file = null,
    blobUrl = "",
    pos = { x: 50, y: 25 }; // posisi potongan foto (persen)

  const inisial = (nama) =>
    String(nama || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((k) => k[0])
      .join("")
      .toUpperCase();

  // ----- Pesan kesalahan yang menyebut cara memperbaikinya -----
  function explain(error) {
    const m = String((error && error.message) || error);
    const code = error && error.code;
    // Kolom profil (nama lengkap, kata-kata, fun fact, foto lain) belum ditambahkan ke tabel yang sudah ada
    if (
      code === "PGRST204" ||
      code === "42703" ||
      /column .*(anggota|schema cache|does not exist)/i.test(m)
    ) {
      return "Kolom profil anggota (nama lengkap, kata-kata, fun fact, foto lain) belum ada di database. Buka Supabase > SQL Editor, tempel seluruh isi anggota-setup.sql yang terbaru, klik Run, lalu coba lagi.";
    }
    if (/anggota_galeri_maks/.test(m)) return "Foto lain paling banyak 3.";
    if (
      code === "PGRST205" ||
      code === "42P01" ||
      /(schema cache|relation .*anggota.* does not exist|bucket not found)/i.test(
        m,
      )
    ) {
      return "Database anggota belum dibuat. Buka Supabase > SQL Editor, tempel seluruh isi anggota-setup.sql, klik Run (cukup sekali), lalu coba lagi.";
    }
    if (/permission denied|row-level security/i.test(m))
      return "Supabase menolak. Jalankan lagi anggota-setup.sql di SQL Editor, lalu masuk ulang.";
    if (/fetch|network/i.test(m))
      return "Tidak bisa menghubungi Supabase. Periksa koneksi internet.";
    return m;
  }

  // ----- Pratinjau dan posisi foto -----
  function paintPos() {
    prevImg.style.objectPosition = `${pos.x}% ${pos.y}%`;
  }
  function showPhoto(src, draggable) {
    prevImg.hidden = !src;
    emptyTx.hidden = !!src;
    emptyTx.textContent = "Belum ada foto";
    if (src) prevImg.src = src;
    else prevImg.removeAttribute("src");
    frame.classList.toggle("can-drag", draggable);
    dragHint.hidden = !draggable;
    if (draggable) {
      frame.tabIndex = 0;
      frame.setAttribute("aria-label", "Atur posisi foto dengan tombol panah");
    } else {
      frame.removeAttribute("tabindex");
      frame.removeAttribute("aria-label");
    }
    if (draggable) paintPos();
    else prevImg.style.objectPosition = "50% 50%";
  }
  function dropBlob() {
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blobUrl = "";
  }

  form.foto.addEventListener("change", () => {
    dropBlob();
    file = form.foto.files[0] || null;
    pos = { x: 50, y: 25 };
    if (!file) {
      showPhoto((editing && editing.foto) || "", false);
      return;
    }
    blobUrl = URL.createObjectURL(file);
    say(msg, "", true);
    showPhoto(blobUrl, true);
  });
  prevImg.addEventListener("error", () => {
    if (!file) return;
    file = null;
    form.foto.value = "";
    dropBlob();
    showPhoto((editing && editing.foto) || "", false);
    say(
      msg,
      "Foto ini tidak bisa dibaca browser. Pakai foto JPG atau PNG.",
      false,
    );
  });

  // Geser foto di dalam bingkai (mouse, jari, atau tombol panah)
  const clamp = (v) => Math.min(100, Math.max(0, v));
  let drag = null;
  frame.addEventListener("pointerdown", (e) => {
    if (!file || !prevImg.naturalWidth) return;
    const w = frame.clientWidth,
      h = frame.clientHeight;
    const s = Math.max(w / prevImg.naturalWidth, h / prevImg.naturalHeight);
    drag = {
      x: e.clientX,
      y: e.clientY,
      px: pos.x,
      py: pos.y,
      ox: prevImg.naturalWidth * s - w,
      oy: prevImg.naturalHeight * s - h,
    };
    frame.setPointerCapture(e.pointerId);
  });
  frame.addEventListener("pointermove", (e) => {
    if (!drag) return;
    if (drag.ox > 1)
      pos.x = clamp(drag.px - ((e.clientX - drag.x) / drag.ox) * 100);
    if (drag.oy > 1)
      pos.y = clamp(drag.py - ((e.clientY - drag.y) / drag.oy) * 100);
    paintPos();
  });
  ["pointerup", "pointercancel"].forEach((n) =>
    frame.addEventListener(n, () => {
      drag = null;
    }),
  );
  frame.addEventListener("keydown", (e) => {
    const step = {
      ArrowLeft: [-5, 0],
      ArrowRight: [5, 0],
      ArrowUp: [0, -5],
      ArrowDown: [0, 5],
    }[e.key];
    if (!file || !step) return;
    e.preventDefault();
    pos = { x: clamp(pos.x + step[0]), y: clamp(pos.y + step[1]) };
    paintPos();
  });

  // Foto dipotong 4:5 sesuai posisi di bingkai, lalu dikecilkan (lebar maks 800px, JPEG)
  async function crop(source, at) {
    const bmp = await createImageBitmap(source);
    const R = 4 / 5;
    let cw = bmp.width,
      ch = bmp.height;
    if (cw / ch > R) cw = ch * R;
    else ch = cw / R;
    const w = Math.round(Math.min(800, cw)),
      h = Math.round(w / R);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    g.fillStyle = "#fff"; // PNG transparan tidak jadi hitam
    g.fillRect(0, 0, w, h);
    g.drawImage(
      bmp,
      ((bmp.width - cw) * at.x) / 100,
      ((bmp.height - ch) * at.y) / 100,
      cw,
      ch,
      0,
      0,
      w,
      h,
    );
    return new Promise((ok, no) =>
      c.toBlob(
        (b) => (b ? ok(b) : no(new Error("Foto tidak bisa diproses."))),
        "image/jpeg",
        0.85,
      ),
    );
  }
  // Foto lain tidak dipotong (bingkainya di pop up berubah bentuk menurut jumlah foto), cukup dikecilkan:
  // sisi terpanjang maks 1200px, JPEG
  async function shrink(source, max = 1200) {
    const bmp = await createImageBitmap(source);
    const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * s);
    c.height = Math.round(bmp.height * s);
    const g = c.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise((ok, no) =>
      c.toBlob(
        (b) => (b ? ok(b) : no(new Error("Foto tidak bisa diproses."))),
        "image/jpeg",
        0.85,
      ),
    );
  }
  async function put(path, blob) {
    const { error } = await sb.storage
      .from(BUCKET)
      .upload(path, blob, { contentType: "image/jpeg" });
    if (error) throw error;
    return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }
  const upload = async (source, at) =>
    put(`${crypto.randomUUID()}.jpg`, await crop(source, at));
  const uploadGaleri = async (source) =>
    put(`galeri/${crypto.randomUUID()}.jpg`, await shrink(source));
  // Foto lama yang sudah tidak dipakai ikut dihapus supaya kuota tidak penuh
  async function removePhotos(urls) {
    const paths = urls
      .map((u) => String(u || "").split(`/object/public/${BUCKET}/`)[1])
      .filter(Boolean);
    if (!paths.length) return;
    const { error } = await sb.storage.from(BUCKET).remove(paths);
    if (error) console.warn("Foto lama tidak terhapus:", error.message);
  }

  // ----- Foto lain (sampai 3) untuk pop up profil -----
  // Tiap petak: url = foto yang sudah tersimpan, file = foto baru yang dipilih (belum diunggah), blob = pratinjaunya
  const GAL_MAX = 3;
  const galEl = $("#gal-slots");
  let gal = [],
    galDirty = false;
  galEl.innerHTML = Array.from(
    { length: GAL_MAX },
    (_, i) =>
      `<div class="slot" data-i="${i}">` +
      `<label class="slot-pick"><input type="file" accept="image/*" aria-label="Pilih foto lain ${i + 1}">` +
      `<img alt="Pratinjau foto lain ${i + 1}" draggable="false" hidden><span class="slot-empty">${ico("plus")}Foto ${i + 1}</span></label>` +
      `<button type="button" class="slot-del" title="Buang foto ini" aria-label="Buang foto lain ${i + 1}" hidden>${ico("x")}</button></div>`,
  ).join("");
  const slotEls = [...galEl.querySelectorAll(".slot")];

  function paintGal() {
    gal.forEach((s, i) => {
      const el = slotEls[i],
        img = el.querySelector("img"),
        src = s.blob || s.url;
      img.hidden = !src;
      if (src) img.src = src;
      else img.removeAttribute("src");
      el.querySelector(".slot-empty").hidden = !!src;
      el.querySelector(".slot-del").hidden = !src;
      el.classList.toggle("has", !!src);
      el.classList.toggle("is-new", !!s.file);
    });
  }
  function clearSlot(i) {
    const s = gal[i];
    if (s.blob) URL.revokeObjectURL(s.blob);
    gal[i] = { url: "", file: null, blob: "" };
    slotEls[i].querySelector("input").value = "";
  }
  // Mengisi petak dari daftar alamat foto tersimpan (kosong untuk anggota baru)
  function setGal(urls = []) {
    gal.forEach((s) => {
      if (s.blob) URL.revokeObjectURL(s.blob);
    });
    gal = Array.from({ length: GAL_MAX }, (_, i) => ({
      url: urls[i] || "",
      file: null,
      blob: "",
    }));
    slotEls.forEach((el) => {
      el.querySelector("input").value = "";
    });
    galDirty = false;
    paintGal();
  }
  galEl.addEventListener("change", (e) => {
    const input = e.target.closest('input[type="file"]');
    if (!input) return;
    const i = Number(input.closest(".slot").dataset.i),
      f = input.files[0];
    if (!f) return; // batal memilih: foto di petak ini tetap
    if (gal[i].blob) URL.revokeObjectURL(gal[i].blob);
    gal[i] = { url: gal[i].url, file: f, blob: URL.createObjectURL(f) };
    galDirty = true;
    say(msg, "", true);
    paintGal();
  });
  galEl.addEventListener("click", (e) => {
    const b = e.target.closest(".slot-del");
    if (!b) return;
    clearSlot(Number(b.closest(".slot").dataset.i));
    galDirty = true;
    paintGal();
  });
  // Foto yang tidak bisa dibaca browser (misalnya HEIC) dikeluarkan lagi dari petaknya
  galEl.addEventListener(
    "error",
    (e) => {
      const slot = e.target.closest && e.target.closest(".slot");
      const i = slot ? Number(slot.dataset.i) : -1;
      if (i < 0 || e.target.tagName !== "IMG" || !gal[i].file) return;
      URL.revokeObjectURL(gal[i].blob);
      gal[i] = { url: gal[i].url, file: null, blob: "" }; // foto tersimpan di petak ini (kalau ada) kembali dipakai
      slot.querySelector("input").value = "";
      paintGal();
      say(
        msg,
        "Foto ini tidak bisa dibaca browser. Pakai foto JPG atau PNG.",
        false,
      );
    },
    true,
  );
  setGal();

  // "@nama", "nama", atau link profil -> "nama"
  function username(value) {
    let s = value.trim();
    if (!s) return null;
    const link = s.match(/instagram\.com\/([^/?#\s]+)/i);
    if (link) s = link[1];
    s = s.replace(/^@/, "");
    if (
      !/^[A-Za-z0-9._]{1,30}$/.test(s) ||
      /^(p|reel|reels|stories|tv|explore)$/i.test(s)
    ) {
      throw new Error(
        "Instagram belum dikenali. Isi nama akunnya saja, misalnya @man1skatv.",
      );
    }
    return s;
  }

  // ----- Formulir -----
  const mark = () =>
    list
      .querySelectorAll("li[data-id]")
      .forEach((li) =>
        li.classList.toggle(
          "is-editing",
          !!editing && li.dataset.id === String(editing.id),
        ),
      );
  function setMode() {
    $("#member-title").textContent = editing
      ? "Ubah anggota"
      : "Tambah anggota";
    $("#member-save").textContent = editing
      ? "Simpan perubahan"
      : "Simpan anggota";
    $("#member-cancel").hidden = !editing;
    editBadge.hidden = !editing;
    editor.classList.toggle("member-editing", !!editing);
    mark();
  }
  // Divisi yang terakhir dipilih dipertahankan, supaya enak menambah banyak anggota satu divisi
  function reset(divisi = form.divisi.value) {
    editing = null;
    file = null;
    dropBlob();
    form.reset();
    form.divisi.value = DIVISI[divisi] ? divisi : "reporter";
    showPhoto("", false);
    setGal();
    say(msg, "", true);
    setMode();
  }
  function startEdit(row) {
    reset(row.divisi);
    editing = row;
    form.nama.value = row.nama;
    form.nama_lengkap.value = row.nama_lengkap || "";
    form.kata_kata.value = row.kata_kata || "";
    form.fun_fact.value = row.fun_fact || "";
    form.instagram.value = row.instagram ? `@${row.instagram}` : "";
    form.urutan.value = row.urutan || "";
    showPhoto(row.foto || "", false);
    setGal(row.galeri || []);
    say(
      msg,
      "Foto lama tetap dipakai kecuali kamu memilih foto baru atau membuangnya.",
      true,
    );
    setMode();
    editor.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  $("#member-cancel").addEventListener("click", () => reset());

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#member-save");
    btn.disabled = true;
    say(msg, "Menyimpan... jangan tutup halaman.", true);
    const target = editing,
      source = file,
      at = { ...pos };
    const slots = gal.map((s) => ({ url: s.url, file: s.file })),
      galChanged = galDirty;
    const fresh = []; // foto yang diunggah kali ini; dibuang lagi kalau datanya gagal disimpan
    try {
      const row = {
        nama: form.nama.value.trim(),
        divisi: form.divisi.value,
        instagram: username(form.instagram.value),
        urutan: Number.parseInt(form.urutan.value, 10) || 0,
        // Kolom profil yang dikosongkan disimpan sebagai null (bukan teks kosong)
        nama_lengkap: form.nama_lengkap.value.trim() || null,
        kata_kata: form.kata_kata.value.trim() || null,
        fun_fact: form.fun_fact.value.trim() || null,
      };
      if (!row.nama) throw new Error("Nama belum diisi.");
      if (source) {
        row.foto = await upload(source, at);
        fresh.push(row.foto);
      }
      // Kolom galeri hanya dikirim kalau foto lainnya diubah; petak kosong dilewati, urutannya tetap
      if (galChanged) {
        row.galeri = [];
        for (const s of slots) {
          if (s.file) {
            const u = await uploadGaleri(s.file);
            fresh.push(u);
            row.galeri.push(u);
          } else if (s.url) row.galeri.push(s.url);
        }
      }
      const { error } = target
        ? await sb.from("anggota").update(row).eq("id", target.id)
        : await sb.from("anggota").insert(row);
      if (error) throw error;
      fresh.length = 0; // foto baru sudah dipakai data tersimpan, jangan ikut dibuang
      const old = [];
      if (target && source) old.push(target.foto);
      if (target && galChanged)
        old.push(
          ...(target.galeri || []).filter((u) => !row.galeri.includes(u)),
        );
      await removePhotos(old);
      reset(row.divisi);
      if (filter !== "semua") filter = row.divisi;
      say(
        msg,
        `${row.nama} tersimpan dan sudah tampil di halaman ${DIVISI[row.divisi]}.`,
        true,
      );
      await load();
    } catch (err) {
      await removePhotos(fresh); // data gagal disimpan: foto yang telanjur diunggah dibuang
      say(msg, `Gagal menyimpan: ${explain(err)}`, false);
    }
    btn.disabled = false;
  });

  // ----- Daftar anggota -----
  function item(r) {
    return (
      `<li data-id="${esc(r.id)}"><div class="th">${r.foto ? `<img src="${esc(r.foto)}" alt="" loading="lazy">` : esc(inisial(r.nama))}</div>` +
      `<div class="tx"><b>${esc(r.nama)}</b><div class="meta"><span class="chip">${esc(DIVISI[r.divisi] || r.divisi)}</span>${r.instagram ? `<span>@${esc(r.instagram)}</span>` : ""}` +
      `${(r.galeri || []).length ? `<span>${r.galeri.length} foto lain</span>` : ""}</div></div>` +
      `<div class="acts"><button type="button" data-a="edit" title="Ubah" aria-label="Ubah ${esc(r.nama)}">${ico("edit")}</button>` +
      `<button type="button" data-a="del" class="danger" title="Hapus" aria-label="Hapus ${esc(r.nama)}">${ico("trash")}</button></div></li>`
    );
  }
  function render() {
    const count = (k) =>
      k === "semua" ? rows.length : rows.filter((r) => r.divisi === k).length;
    tabsEl.innerHTML = [["semua", "Semua"], ...Object.entries(DIVISI)]
      .map(
        ([k, l]) =>
          `<button type="button" data-f="${k}" aria-pressed="${filter === k}">${l}<b>${count(k)}</b></button>`,
      )
      .join("");
    const show = rows.filter((r) => filter === "semua" || r.divisi === filter);
    list.innerHTML = show.length
      ? show.map(item).join("")
      : `<li class="empty">${ico("inbox")}<span>Belum ada anggota di sini. Isi formulirnya, lalu simpan.</span></li>`;
    mark();
  }
  async function load() {
    const { data, error } = await sb
      .from("anggota")
      .select("*")
      .order("divisi")
      .order("urutan")
      .order("nama");
    if (error) {
      rows = [];
      tabsEl.innerHTML = "";
      list.innerHTML = `<li class="empty">Gagal memuat daftar: ${esc(explain(error))}</li>`;
      return;
    }
    rows = data;
    render();
  }
  tabsEl.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) {
      filter = b.dataset.f;
      render();
    }
  });
  list.addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-a]");
    if (!b) return;
    const row = rows.find((r) => String(r.id) === b.closest("li").dataset.id);
    if (!row) return;
    if (b.dataset.a === "edit") {
      startEdit(row);
      return;
    }
    if (
      !confirm(
        `Hapus ${row.nama} dari ${DIVISI[row.divisi] || row.divisi}? Ini tidak bisa dibatalkan.`,
      )
    )
      return;
    b.disabled = true;
    const { error } = await sb.from("anggota").delete().eq("id", row.id);
    if (!error) {
      await removePhotos([row.foto, ...(row.galeri || [])]);
      if (editing && editing.id === row.id) reset();
    }
    say(
      listMsg,
      error
        ? `Gagal menghapus: ${explain(error)}`
        : `${row.nama} sudah dihapus.`,
      !error,
    );
    load();
  });

  // ----- Muat daftar setelah masuk (formulir masuk diurus admin.js) -----
  function session(user) {
    const on = !!user;
    if (on === shown) return;
    shown = on;
    if (!on) return;
    filter = "semua";
    reset("reporter");
    say(listMsg, "", true);
    list.innerHTML = '<li class="sk" aria-hidden="true"></li>'.repeat(3);
    load();
  }
  sb.auth
    .getSession()
    .then(({ data }) => session(data.session && data.session.user));
  sb.auth.onAuthStateChange((_e, s) => session(s && s.user));
})();
