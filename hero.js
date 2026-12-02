/* =====================================================================
   TUGAS 1 - HALAMAN DEPAN
   Konsep OOP : CLASS & OBJECT
   Kelas      : HeroSlider  (slider foto + video di bagian paling atas website)

   Dimuat SETELAH supabase-config.js (memakai $, $$, esc) dan SEBELUM script.js.

   Cara menjelaskan ke dosen:
   - CLASS  = cetakan. HeroSlider adalah cetakan "slider hero".
   - OBJECT = hasil cetakan. Di script.js ada satu baris:
         const hero = new HeroSlider({ ... });
     "hero" adalah objek. Ia punya DATA (slides, idx, timer) dan PERILAKU (perbarui, keSlide, tahan).
   - Dulu data slider berupa variabel lepas dan fungsi lepas (renderHero, heroKe, heroTahan, ...).
     Sekarang semuanya dibungkus dalam satu kelas, jadi rapi dan mudah dipakai ulang.
   ===================================================================== */

class HeroSlider {
  /* CONSTRUCTOR: dipanggil otomatis oleh `new HeroSlider(...)`. Tugasnya menyiapkan data awal
     dan memasang pendengar klik/geser. Elemen HTML dikirim dari luar supaya kelas ini tidak
     bergantung pada id tertentu. */
  constructor({ perangkat, elemen, track, bars, nav, caption }) {
    this.perangkat = perangkat;      // 'hp' atau 'desktop' -> menentukan daftar banner yang dipakai
    this.el = elemen;                // pembungkus hero (untuk gestur geser)
    this.track = track;              // baris yang berisi semua slide
    this.bars = bars;                // titik/bar penunjuk slide
    this.nav = nav;                  // area navigasi (disembunyikan bila slide < 2)
    this.caption = caption;          // teks keterangan di bawah slide

    this.slides = [];                // data slide yang sedang tampil
    this.idx = 0;                    // nomor slide aktif
    this.timer = null;               // timer pindah slide otomatis
    this.ditahan = false;            // true = slider dijeda (mis. saat halaman Toko dibuka)
    this.sig = '';                   // "sidik jari" data, supaya tidak render ulang bila data sama

    this.#pasangPendengar();
  }

  /* ---------- Memilih banner yang cocok untuk perangkat ini ---------- */
  daftar(banner) {
    const utama = this.perangkat === 'hp' ? 'hero_hp' : 'hero_desktop';
    const cadangan = this.perangkat === 'hp' ? 'hero_desktop' : 'hero_hp';
    let l = banner.filter(b => b.bagian === utama && b.aktif !== false);
    if (!l.length) l = banner.filter(b => b.bagian === cadangan && b.aktif !== false);
    return l;
  }

  /* ---------- Menggambar slide (dipanggil tiap data banner berubah) ---------- */
  perbarui(banner) {
    const l = this.daftar(banner);
    const sig = JSON.stringify(l.map(b => [b.id, b.url, b.jenis, b.judul, b.urutan]));
    if (sig === this.sig) return;                       // data sama -> tidak perlu menggambar ulang
    this.sig = sig; this.slides = l; this.idx = 0;
    clearTimeout(this.timer);

    if (!l.length) { this.#tampilKosong(); return; }

    this.track.innerHTML = l.map((b, i) => `<div class="hero-slide" aria-hidden="${i !== 0}">` + (b.jenis === 'video'
      ? `<video src="${esc(b.url)}" muted playsinline webkit-playsinline disablepictureinpicture disableremoteplayback preload="${i === 0 ? 'auto' : 'metadata'}" ${l.length === 1 ? 'loop' : ''}></video>`
      : `<img src="${esc(b.url)}" alt="${esc(b.judul || 'Promo Laptop Makassar')}" ${i === 0 ? '' : 'loading="lazy"'} onerror="this.onerror=null;this.src=window.FOTO_KOSONG">`) + `</div>`).join('');

    $$('video', this.track).forEach(v => {
      v.addEventListener('ended', () => { if (this.slides.length > 1) this.keSlide(this.idx + 1); });
      v.muted = true; v.defaultMuted = true;            // video hero selalu senyap agar autoplay tidak diblokir
      v.addEventListener('error', () => this.#videoRusak(v));
      // codec tidak didukung (mis. HEVC/H.265): metadata terbaca tapi gambar tidak ada -> layar hitam
      const cek = () => { if (!v.videoWidth) this.#videoRusak(v); };
      v.addEventListener('loadedmetadata', cek);
      v.addEventListener('loadeddata', cek);
    });
    this.bars.innerHTML = l.map((_, i) => `<button type="button" aria-label="Slide ${i + 1}" data-i="${i}"></button>`).join('');
    this.nav.hidden = l.length < 2;
    this.keSlide(0, true);
  }

  /* ---------- Pindah ke slide nomor i (melingkar: setelah terakhir kembali ke pertama) ---------- */
  keSlide(i) {
    const n = this.slides.length; if (!n) return;
    this.idx = ((i % n) + n) % n;
    this.track.style.transform = `translateX(-${this.idx * 100}%)`;
    $$('.hero-slide', this.track).forEach((s, k) => s.setAttribute('aria-hidden', String(k !== this.idx)));
    $$('button', this.bars).forEach((b, k) => b.setAttribute('aria-current', String(k === this.idx)));
    const s = this.slideAktif();
    this.caption.textContent = s.judul || '';
    $$('video', this.track).forEach(v => { v.pause(); v.currentTime = 0; v.muted = true; });
    clearTimeout(this.timer);
    if (s.jenis === 'video') {
      const v = this.videoAktif();
      if (v && v.closest('.hero-slide')?.dataset.rusak) this.jadwalkan(3000);
      else if (v && !this.ditahan) v.play().catch(() => this.jadwalkan(6000));
    } else this.jadwalkan(5500);
  }

  /* ---------- Jeda / lanjut (dipakai saat halaman Toko dibuka atau tab disembunyikan) ---------- */
  tahan(ya) {
    this.ditahan = ya;
    const v = this.videoAktif();
    if (ya) { clearTimeout(this.timer); if (v) v.pause(); }
    else if (this.slideAktif()) {
      if (v) v.play().catch(() => {});
      else if (this.slideAktif().jenis !== 'video') this.jadwalkan(5500);
    }
  }

  slideAktif() { return this.slides[this.idx]; }
  videoAktif() { return this.track.children[this.idx]?.querySelector('video') || null; }

  jadwalkan(ms) {
    clearTimeout(this.timer);
    if (this.slides.length < 2 || this.ditahan) return;
    this.timer = setTimeout(() => this.keSlide(this.idx + 1), ms);
  }

  /* ---------- Bagian di bawah ini hanya dipakai di dalam kelas ---------- */
  #tampilKosong() {
    this.track.innerHTML = `<div class="hero-slide"><div class="hero-kosong"><b>Laptop Makassar</b><span>Laptop baru dan bekas berkualitas</span></div></div>`;
    this.nav.hidden = true; this.caption.textContent = '';
  }

  /* Video yang tidak bisa diputar diganti slide bermerek (bukan layar hitam), lalu lanjut ke slide berikutnya */
  #videoRusak(v) {
    const slide = v.closest('.hero-slide'); if (!slide || slide.dataset.rusak) return;
    slide.dataset.rusak = '1';
    const aktif = this.track.children[this.idx] === slide;
    slide.innerHTML = `<div class="hero-kosong"><b>Laptop Makassar</b><span>Laptop baru dan bekas berkualitas</span></div>`;
    if (aktif) this.jadwalkan(3000);
  }

  #pasangPendengar() {
    this.bars.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) this.keSlide(+b.dataset.i); });
    this.#pasangGeser(d => this.keSlide(this.idx + d));
  }

  /* Geser jari/mouse kiri-kanan untuk pindah slide */
  #pasangGeser(aksi) {
    let x0 = null, y0 = 0;
    this.el.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; x0 = e.clientX; y0 = e.clientY; });
    this.el.addEventListener('pointerup', e => {
      if (x0 === null) return;
      const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) aksi(dx < 0 ? 1 : -1);
    });
    this.el.addEventListener('pointercancel', () => { x0 = null; });
  }
}
