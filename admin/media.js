/* =====================================================================
   TUGAS 4 - PANEL ADMIN
   Konsep OOP : OVERLOADING (satu nama method, beberapa bentuk parameter)
   Kelas      : PenyimpanMedia  (unggah dan hapus foto/video di Supabase Storage)

   Dimuat SETELAH supabase-config.js dan admin-auth.js, SEBELUM admin.js.

   Cara menjelaskan ke dosen:
   - Overloading = method yang namanya sama, tetapi bisa dipanggil dengan bentuk parameter
     yang berbeda, dan ia menyesuaikan perilakunya.
   - Method unggah() punya 4 bentuk panggilan:
         media.unggah(file)                           -> satu file, folder 'umum'
         media.unggah(file, 'produk')                 -> satu file ke folder tertentu
         media.unggah([file1, file2], 'produk')       -> BANYAK file sekaligus (hasilnya daftar URL)
         media.unggah({ file, folder: 'unggulan' })   -> objek opsi
   - Bahasa Java/C++ punya overloading bawaan. JavaScript tidak, jadi kita MENYIMULASIKANNYA:
     method menerima `...arg`, lalu memeriksa jumlah dan tipe argumen untuk memilih bentuknya.
   - Contoh pemakaian nyata di admin.js:
         bentuk 2 : unggah foto hero/foto toko      -> media.unggah(x.file, bagian)
         bentuk 3 : simpan produk (sampai 6 foto)   -> media.unggah(daftarFile, 'produk')
         bentuk 4 : foto produk unggulan            -> media.unggah({ file, folder: 'unggulan' })
   ===================================================================== */

class PenyimpanMedia {
  constructor(klien, bucket, batasMb = 50) {
    this.klien = klien;                                   // klien Supabase
    this.bucket = bucket;                                 // nama bucket Storage ('media')
    this.batasMb = batasMb;                               // batas ukuran file (paket gratis 50 MB)
    this.penanda = `/storage/v1/object/public/${bucket}/`;
  }

  /* ---------- OVERLOADING: satu nama, empat bentuk ---------- */
  async unggah(...arg) {
    let file, folder = 'umum';

    if (arg.length === 1 && arg[0] instanceof Blob) {                        // bentuk 1: unggah(file)
      [file] = arg;
    } else if (arg.length === 2 && arg[0] instanceof Blob && typeof arg[1] === 'string') {   // bentuk 2: unggah(file, folder)
      [file, folder] = arg;
    } else if (arg.length === 2 && Array.isArray(arg[0]) && typeof arg[1] === 'string') {    // bentuk 3: unggah([file...], folder)
      return this.#unggahBanyak(arg[0], arg[1]);
    } else if (arg.length === 1 && arg[0] && typeof arg[0] === 'object' && arg[0].file instanceof Blob) {  // bentuk 4: unggah({ file, folder })
      ({ file, folder = 'umum' } = arg[0]);
    } else {
      throw new TypeError('unggah(): kombinasi parameter tidak dikenali');
    }
    return this.#unggahSatu(file, folder);
  }

  /* ---------- Hapus file lama dari bucket, berdasarkan URL publiknya ---------- */
  pathDari(url) {
    const i = String(url || '').indexOf(this.penanda);
    return i < 0 ? null : decodeURIComponent(url.slice(i + this.penanda.length).split('?')[0]);
  }
  async hapus(url) {
    const p = this.pathDari(url);
    if (p) { try { await this.klien.storage.from(this.bucket).remove([p]); } catch (e) { console.warn('Gagal hapus file lama:', e); } }
  }

  /* ---------- Gambar dikecilkan dan diubah ke JPEG sebelum diunggah (hemat kuota) ---------- */
  kompres(file, maks = 1920, kualitas = 0.85) {
    return new Promise((ok, gagal) => {
      const img = new Image(), u = URL.createObjectURL(file);
      img.onload = () => {
        const s = Math.min(1, maks / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(b => { URL.revokeObjectURL(u); b ? ok(b) : gagal(new Error('Gagal memproses gambar')); }, 'image/jpeg', kualitas);
      };
      img.onerror = () => { URL.revokeObjectURL(u); gagal(new Error('Gambar tidak bisa dibaca')); };
      img.src = u;
    });
  }

  /* ---------- Bagian dalam: dipakai oleh unggah() ---------- */
  async #unggahSatu(file, folder) {
    let blob = file, ext = (file.name.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
    if (file.type.startsWith('image/') && !/gif|svg/.test(file.type)) { blob = await this.kompres(file); ext = 'jpg'; }
    if (blob.size > this.batasMb * 1024 * 1024) throw new Error(`"${file.name}" lebih dari ${this.batasMb} MB`);
    const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await this.klien.storage.from(this.bucket).upload(path, blob, { cacheControl: '31536000', upsert: false, contentType: blob.type || file.type });
    if (error) throw error;
    return this.klien.storage.from(this.bucket).getPublicUrl(path).data.publicUrl;
  }

  /* Banyak file: diunggah berurutan. Bila satu gagal, file yang sudah terunggah dihapus lagi
     agar tidak ada file yatim di bucket. */
  async #unggahBanyak(daftar, folder) {
    const hasil = [];
    try {
      for (const f of daftar) hasil.push(await this.#unggahSatu(f, folder));
    } catch (e) {
      for (const u of hasil) await this.hapus(u);
      throw e;
    }
    return hasil;                                          // daftar URL, urutannya sama dengan daftar file
  }
}
