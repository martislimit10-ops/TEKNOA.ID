/* =====================================================================
   TUGAS 2 - KATALOG TOKO, KERANJANG & CHECKOUT WHATSAPP
   Konsep OOP : INHERITANCE (pewarisan) + OVERRIDING (menimpa method)
   Kelas      : Produk (induk) -> LaptopBekas dan LaptopBaru (anak)
                KatalogToko (mengambil produk dari Supabase)

   Dimuat SETELAH supabase-config.js (memakai KONDISI, KATEGORI, rupiah, FOTO_KOSONG)
   dan SEBELUM script.js.
   File ini menggantikan oop.js yang lama (oop.js sudah dihapus).

   Cara menjelaskan ke dosen:
   - INHERITANCE : laptop bekas dan laptop baru punya banyak kesamaan (merek, harga, spek, foto).
     Kesamaan itu ditulis SEKALI di kelas induk Produk. Kelas anak cukup menulis
         class LaptopBekas extends Produk
     dan otomatis mewarisi semuanya, tanpa menulis ulang.
   - OVERRIDING  : ada hal yang BEDA. Keterangan kondisi dan garansi laptop bekas tidak sama
     dengan laptop baru. Maka method infoKondisi() dan pesanBeli() ditulis ulang (ditimpa)
     di kelas anak. Nama method sama, isinya beda.
   - Hasilnya: kode lain cukup memanggil  p.infoKondisi()  atau  p.pesanBeli()
     tanpa perlu `if (bekas) ... else ...`. Objek yang menentukan sendiri jawabannya.
   ===================================================================== */

/* ---------------------------------------------------------------------
   KELAS INDUK: satu laptop di katalog. Berisi semua yang SAMA untuk bekas maupun baru.
   --------------------------------------------------------------------- */
class Produk {
  /* Constructor: menerima data dari Supabase lalu memastikan tiap nilai bertipe benar,
     sehingga bagian lain website tidak perlu memeriksa ulang. */
  constructor(data = {}) {
    this.id = data.id;
    this.kategori = String(data.kategori || '');
    this.merek = String(data.merek || '');
    this.seri = String(data.seri || '');
    this.harga = Produk.angka(data.harga);
    this.hargaNormal = data.hargaNormal ? Produk.angka(data.hargaNormal) : null;
    this.tersedia = data.tersedia !== false;
    this.tags = Array.isArray(data.tags) ? data.tags.map(String) : [];
    this.galeri = Array.isArray(data.galeri) && data.galeri.length ? data.galeri.map(String) : [window.FOTO_KOSONG];
    this.spek = data.spek && typeof data.spek === 'object' ? { ...data.spek } : {};
    this.deskripsi = String(data.deskripsi || '').trim();
    this.kondisi = KONDISI[data.kondisi] ? data.kondisi : 'bekas';
  }

  static angka(v) { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : 0; }

  get nama() { return `${this.merek} ${this.seri}`.trim(); }
  get foto() { return this.galeri[0]; }

  /* ----- method yang dipakai sama oleh semua jenis laptop ----- */
  punyaTag(tag) { return this.tags.includes(tag); }
  hemat() { return this.hargaNormal && this.hargaNormal > this.harga ? this.hargaNormal - this.harga : 0; }
  /* Ringkasan satu baris di kartu produk: processor, RAM, storage */
  ringkasSpek() {
    const s = this.spek;
    return [s.processor, s.ram && `RAM ${s.ram}`, s.storage].filter(Boolean).join(', ');
  }
  labelKondisi() { return this.infoKondisi().label; }

  /* ----- method yang AKAN DITIMPA (override) oleh kelas anak ----- */
  infoKondisi() { return KONDISI.bekas; }
  pesanBeli() {
    return `Halo Laptop Makassar, saya ingin membeli:\n\n${this.nama}\nHarga: ${rupiah(this.harga)}`
      + `\n\nMohon info ketersediaan unit dan cara pembayarannya. Terima kasih.`;
  }

  /* Pabrik objek: membaca satu baris tabel produk di Supabase, lalu memilih
     kelas anak yang tepat (LaptopBaru atau LaptopBekas). */
  static dariDb(r) {
    const urai = (v, awal) => {
      if (typeof v !== 'string') return v ?? awal;
      try { return JSON.parse(v); } catch { return awal; }
    };
    const tambahan = urai(r.foto_tambahan, []);
    const data = {
      id: r.id, kategori: r.kategori, merek: r.merek, seri: r.seri,
      harga: r.harga, hargaNormal: r.harganormal, tersedia: r.status !== 'tidak_tersedia',
      tags: urai(r.tags, []), spek: urai(r.spek, {}), deskripsi: r.deskripsi, kondisi: r.kondisi,
      galeri: [r.foto || window.FOTO_KOSONG,
        ...(Array.isArray(tambahan) ? tambahan.filter(u => typeof u === 'string' && /^https?:\/\//i.test(u)) : [])]
    };
    return r.kondisi === 'baru' ? new LaptopBaru(data) : new LaptopBekas(data);
  }
}

/* ---------------------------------------------------------------------
   KELAS ANAK 1: laptop bekas.
   `extends Produk` = mewarisi semua milik Produk.
   `super(...)`     = memanggil constructor induk.
   --------------------------------------------------------------------- */
class LaptopBekas extends Produk {
  constructor(data) { super({ ...data, kondisi: 'bekas' }); }

  infoKondisi() { return KONDISI.bekas; }                    // OVERRIDE: keterangan khusus bekas
  pesanBeli() {                                              // OVERRIDE: pesan WhatsApp + info kondisi & garansi
    return `${super.pesanBeli()}\n\nKondisi: ${this.labelKondisi()} (${this.infoKondisi().garansi})`;
  }
}

/* ---------------------------------------------------------------------
   KELAS ANAK 2: laptop baru. Struktur sama, isi override berbeda
   (garansi 1 tahun, kelengkapan charger original, dst).
   --------------------------------------------------------------------- */
class LaptopBaru extends Produk {
  constructor(data) { super({ ...data, kondisi: 'baru' }); }

  infoKondisi() { return KONDISI.baru; }                     // OVERRIDE
  pesanBeli() {                                              // OVERRIDE
    return `${super.pesanBeli()}\n\nKondisi: ${this.labelKondisi()} (${this.infoKondisi().garansi})`;
  }
}

/* ---------------------------------------------------------------------
   KatalogToko: mengambil produk dari Supabase (filter kategori & label di halaman Toko).
   Semua pembacaan tabel produk lewat kelas ini, dan hasilnya sudah berupa objek
   LaptopBekas / LaptopBaru.
   --------------------------------------------------------------------- */
class KatalogToko {
  constructor(klien, daftarKategori = KATEGORI) {
    if (!klien || typeof klien.from !== 'function') throw new TypeError('KatalogToko butuh klien Supabase');
    this.klien = klien;
    this.kategoriSah = new Set(daftarKategori.map(k => k.id));
    this.semua = [];                 // semua produk terakhir yang dimuat
    this.nomorTerakhir = 0;          // penanda permintaan terbaru: hasil permintaan lama diabaikan
  }

  get kategori() { return [{ id: 'all', label: 'Semua Laptop' }, ...KATEGORI]; }
  labelKategori(id) { return (this.kategori.find(k => k.id === id) || {}).label || ''; }

  /* Satu-satunya tempat yang bertanya ke tabel produk. kat = null -> semua laptop. */
  async tanya(kat) {
    const buat = urut => {
      let q = this.klien.from('produk').select('*');
      if (kat) q = q.eq('kategori', kat);
      return urut === 'waktu' ? q.order('created_at', { ascending: false }) : q.order('id', { ascending: false });
    };
    let r = await buat('waktu');            // produk terbaru di depan
    if (r.error) r = await buat('id');      // bila kolom created_at belum ada
    if (r.error) throw r.error;
    return (r.data || []).map(Produk.dariDb);
  }

  /* Muat semua produk (untuk beranda, keranjang, dan detail produk) */
  async muatSemua() {
    this.semua = await this.tanya(null);
    return this.semua;
  }

  /* Ambil produk menurut filter: ambil({ kat: 'gaming', tag: 'promo' }). Keduanya boleh kosong. */
  async ambil({ kat = null, tag = null } = {}) {
    if (kat === 'all' || kat === '') kat = null;
    if (kat && !this.kategoriSah.has(kat)) throw new RangeError(`Kategori tidak dikenal: ${kat}`);
    const nomor = ++this.nomorTerakhir;
    const data = await this.tanya(kat);
    const hasil = tag ? data.filter(p => p.punyaTag(tag)) : data;
    return { data: hasil, basi: nomor !== this.nomorTerakhir };   // basi = sudah ada permintaan yang lebih baru
  }
}
