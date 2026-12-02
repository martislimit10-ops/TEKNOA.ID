/* =====================================================================
   TUGAS 5 - INTEGRASI & SINKRONISASI REALTIME
   Konsep OOP : CONSTRUCTOR (konstruktor)
   Kelas      : PendengarRealtime  (mendengarkan perubahan data di Supabase)

   Dimuat SETELAH supabase-config.js. Dipakai oleh DUA halaman:
   - website pembeli (script.js)  -> channel 'perubahan-toko'
   - panel admin (admin.js)       -> channel 'admin-permintaan'
   Admin memuatnya lewat  <script src="../realtime.js">

   Cara menjelaskan ke dosen:
   - Constructor = method khusus bernama `constructor` yang berjalan OTOMATIS saat objek dibuat
     dengan `new`. Tugasnya menyiapkan objek agar siap pakai.
   - Constructor PendengarRealtime melakukan 4 hal:
        1. MEMERIKSA parameter (klien Supabase, nama channel, fungsi pemanggil balik),
        2. mengisi NILAI BAWAAN (tunda 400 ms, semua tabel) bila tidak diisi,
        3. menyiapkan DATA awal objek (timer, channel, status aktif),
        4. langsung MENYALAKAN langganan realtime.
   - Satu kelas, dua objek dengan pengaturan berbeda:
        new PendengarRealtime(sb, 'perubahan-toko',   { saatBerubah })                       -> semua tabel
        new PendengarRealtime(sb, 'admin-permintaan', { tabel: 'permintaan_stok', saatBerubah }) -> satu tabel
   - Alur realtime: admin mengubah data -> Supabase memberi kabar -> objek ini menerima ->
     tampilan pembeli dan admin diperbarui TANPA muat ulang halaman.
   ===================================================================== */

class PendengarRealtime {
  /* CONSTRUCTOR
     klien       : klien Supabase (sb)
     namaChannel : nama saluran, bebas tapi harus unik per halaman
     opsi.saatBerubah : fungsi yang dipanggil tiap ada perubahan data (wajib)
     opsi.tabel       : nama tabel yang didengarkan; kosong = semua tabel
     opsi.tunda       : jeda (ms) untuk method tunda(); bawaan 400 */
  constructor(klien, namaChannel, { saatBerubah, tabel = null, tunda = 400 } = {}) {
    // 1. Memeriksa parameter
    if (!klien || typeof klien.channel !== 'function') throw new TypeError('PendengarRealtime butuh klien Supabase');
    if (typeof namaChannel !== 'string' || !namaChannel.trim()) throw new TypeError('PendengarRealtime butuh nama channel');
    if (typeof saatBerubah !== 'function') throw new TypeError('PendengarRealtime butuh fungsi saatBerubah');

    // 2 dan 3. Mengisi data objek (nilai bawaan sudah ada di parameter di atas)
    this.klien = klien;
    this.namaChannel = namaChannel;
    this.saatBerubah = saatBerubah;
    this.tabel = tabel;
    this.jeda = Math.max(0, Number(tunda) || 0);
    this.timer = null;               // timer untuk tunda()
    this.channel = null;             // saluran Supabase
    this.aktif = false;              // true bila langganan berhasil dinyalakan

    // 4. Langsung dinyalakan begitu objek jadi
    this.mulai();
  }

  /* Menyalakan langganan perubahan data. Bila gagal, website tetap jalan tanpa realtime. */
  mulai() {
    try {
      const filter = { event: '*', schema: 'public' };
      if (this.tabel) filter.table = this.tabel;
      this.channel = this.klien.channel(this.namaChannel)
        .on('postgres_changes', filter, p => this.saatBerubah(p))
        .subscribe();
      this.aktif = true;
    } catch (e) {
      this.aktif = false;
      console.warn(`Realtime "${this.namaChannel}" tidak aktif:`, e);
    }
  }

  /* Menjalankan fungsi setelah jeda. Bila ada beberapa perubahan beruntun (mis. admin mengubah
     banyak data sekaligus), hanya yang terakhir yang dijalankan, jadi halaman tidak dimuat berkali-kali. */
  tunda(fungsi) {
    clearTimeout(this.timer);
    this.timer = setTimeout(fungsi, this.jeda);
  }

  /* Mematikan langganan (tidak dipakai sekarang, tersedia bila dibutuhkan) */
  berhenti() {
    clearTimeout(this.timer);
    if (this.channel) this.klien.removeChannel(this.channel);
    this.channel = null; this.aktif = false;
  }
}
