/* =====================================================================
   TUGAS 3 - AUTENTIKASI, AKUN & PERMINTAAN STOK
   Konsep OOP : ENCAPSULATION (enkapsulasi / membungkus data)
   Kelas      : Sesi   (data pengguna yang sedang login beserta perannya)

   Cara menjelaskan ke dosen:
   - Encapsulation = data disembunyikan di dalam kelas, dan hanya bisa disentuh lewat
     "pintu resmi" (getter dan method) yang kita atur sendiri.
   - Di kelas Sesi, #id, #email, dan #peran bertanda # artinya PRIVATE: kode di luar kelas
     TIDAK bisa membaca atau mengubahnya langsung. Contoh di Console browser:
         sesi.#peran           -> error (tidak bisa diakses)
         sesi.peran = 'admin'  -> error (sengaja dilarang oleh setter)
   - Peran hanya bisa berubah lewat perbaruiPeran(), dan method itu menolak nilai ngawur.
     Jadi orang tidak bisa "menjadikan dirinya admin" dari Console. (Keamanan sebenarnya
     tetap di database lewat RLS; kelas ini menjaga agar kode di browser juga rapi dan konsisten.)
   ===================================================================== */
class Sesi {
  static PERAN_SAH = ['user', 'admin', 'owner'];

  #id;        // id pengguna dari Supabase Auth
  #email;     // email pengguna
  #peran;     // 'user' | 'admin' | 'owner' | null (null = belum diketahui / gagal diperiksa)

  /* Constructor: menyiapkan data awal dan memvalidasi peran */
  constructor(user, peran = null) {
    this.#id = user && user.id;
    this.#email = (user && user.email) || '';
    this.#peran = Sesi.PERAN_SAH.includes(peran) ? peran : null;
  }

  /* ----- GETTER: pintu resmi untuk MEMBACA data ----- */
  get id() { return this.#id; }
  get email() { return this.#email; }
  get peran() { return this.#peran; }
  get peranPasti() { return this.#peran !== null; }                       // peran sudah diketahui?
  get adalahAdmin() { return this.#peran === 'admin' || this.#peran === 'owner'; }
  get adalahOwner() { return this.#peran === 'owner'; }

  /* ----- SETTER yang sengaja dilarang: peran tidak boleh diubah dengan  sesi.peran = ... ----- */
  set peran(_) { throw new Error('Peran tidak boleh diubah langsung. Gunakan perbaruiPeran() dengan hasil dari database.'); }

  /* ----- METHOD: satu-satunya jalan MENGUBAH peran, dengan validasi ----- */
  perbaruiPeran(peranBaru) {
    if (!Sesi.PERAN_SAH.includes(peranBaru)) throw new RangeError('Peran tidak dikenal: ' + peranBaru);
    this.#peran = peranBaru;
  }
}

const LMAuth = (() => {
  const KEY_TANDA = 'lm_login_baru';
  let gsiSiap = false, noncePolos = '';
  const api = { onGalat: () => {}, keluarSengaja: false };

  /* Alamat kembali setelah login. Dinormalkan (tanpa "index.html") supaya SAMA PERSIS dengan satu entri
     "Redirect URLs" di Supabase. Bila tidak cocok, Supabase mengalihkan ke Site URL -> login "gagal". */
  const alamatKembali = () => location.origin + location.pathname.replace(/index\.html$/, '');
  /* Browser dalam aplikasi (Instagram, TikTok, Facebook, dll.): Google MEMBLOKIR login di sana. */
  api.dalamAplikasi = () => /(Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|BytedanceWebview|Line\/|Snapchat|Twitter|MicroMessenger)/i.test(navigator.userAgent || '');
  const PESAN_APLIKASI = 'Login Google tidak bisa dibuka di browser dalam aplikasi (Instagram/TikTok/Facebook). Ketuk menu ⋯ lalu pilih "Buka di Chrome/Safari", atau masuk dengan email.';

  const acak = () => { const b = new Uint8Array(32); crypto.getRandomValues(b); return btoa(String.fromCharCode(...b)); };
  const sha256hex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))]
    .map(x => x.toString(16).padStart(2, '0')).join('');
  const gsiAda = () => !!(window.google && google.accounts && google.accounts.id);
  const tungguGsi = (ms = 5000) => new Promise(ok => {
    const t0 = Date.now();
    (function cek() { if (gsiAda()) return ok(true); if (Date.now() - t0 > ms) return ok(false); setTimeout(cek, 100); })();
  });

  /* Penanda "login baru": dipakai agar admin otomatis diarahkan ke panel
     HANYA tepat setelah login (bukan setiap kali membuka katalog). */
  api.tandai = () => { try { sessionStorage.setItem(KEY_TANDA, String(Date.now())); } catch (e) {} };
  api.tandaAktif = () => { try { const t = +sessionStorage.getItem(KEY_TANDA); return !!t && Date.now() - t < 10 * 60 * 1000; } catch (e) { return false; } };
  api.hapusTanda = () => { try { sessionStorage.removeItem(KEY_TANDA); } catch (e) {} };

  async function onCredential(res) {
    api.sedangProses = true;
    api.tandai();   /* semua jalur login Google harus menandai "login baru" agar admin diarahkan ke /admin/ */
    try {
      const { error } = await sb.auth.signInWithIdToken({ provider: 'google', token: res.credential, nonce: noncePolos });
      if (error) throw error;
    } catch (e) { console.error('Login Google gagal:', e); api.sedangProses = false; api.hapusTanda(); api.onGalat(api.ramahGalat(e, 'google')); }
  }

  /* Menyiapkan Google Identity Services. false = tidak bisa dipakai (Client ID kosong / skrip Google diblokir). */
  api.siapkan = async () => {
    if (typeof GOOGLE_CLIENT_ID === 'undefined' || !GOOGLE_CLIENT_ID) return false;
    if (!(await tungguGsi())) return false;
    if (!gsiSiap) {
      noncePolos = acak();
      google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: onCredential,
        nonce: await sha256hex(noncePolos),   /* Google menerima nonce ter-hash; Supabase menerima yang asli */
        use_fedcm_for_prompt: true,
        auto_select: false,
        cancel_on_tap_outside: true,
        itp_support: true
      });
      gsiSiap = true;
    }
    return true;
  };

  /* Popup pilih akun. tidakTampil() dipanggil bila Google menolak menampilkannya. */
  api.prompt = tidakTampil => {
    api.sedangProses = false;
    if (api.dalamAplikasi()) { api.onGalat(new Error(PESAN_APLIKASI)); return; }
    /* Mode FedCM tidak memanggil isNotDisplayed(); popup juga bisa ditahan Google (cooldown) tanpa kabar.
       Jadi: bila 3,5 detik tidak ada respons dan tidak sedang memproses, buka lembar pilihan login. */
    setTimeout(() => { if (!api.sedangProses && document.visibilityState === 'visible') tidakTampil(); }, 3500);
    try {
      google.accounts.id.prompt(n => {
        try {
          if (n.isNotDisplayed() || (n.isSkippedMoment() && n.getSkippedReason && n.getSkippedReason() !== 'user_cancel')) tidakTampil();
        } catch (e) { /* mode FedCM: tidak semua status tersedia */ }
      });
    } catch (e) { tidakTampil(); }
  };

  /* Tombol resmi Google (cadangan yang selalu bisa diklik). */
  api.renderTombol = async el => {
    if (!el) return false;
    if (!(await api.siapkan())) return false;
    el.innerHTML = '';
    google.accounts.id.renderButton(el, { type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', locale: 'id', logo_alignment: 'left', width: 280 });
    return true;
  };

  const NAMA_TAMPIL = { google: 'Google', facebook: 'Facebook', apple: 'Apple', microsoft: 'Microsoft', chatgpt: 'ChatGPT' };

  /* Pesan galat yang ramah. Provider yang belum diaktifkan di Supabase paling sering jadi penyebab. */
  api.ramahGalat = (e, nama) => {
    const m = String((e && e.message) || e || '');
    if (/provider is not enabled|unsupported provider|not enabled/i.test(m))
      return new Error('Login ' + (NAMA_TAMPIL[nama] || 'ini') + ' belum diaktifkan di toko ini. Pakai pilihan lain dulu ya.');
    if (/failed to fetch|networkerror|network request|load failed/i.test(m))
      return new Error('Tidak ada koneksi internet. Periksa jaringan lalu coba lagi.');
    if (/popup_closed|access_denied|user_cancel|cancell?ed/i.test(m))
      return new Error('Login dibatalkan. Coba lagi bila ingin melanjutkan.');
    if (/nonce|audience|client id|origin_mismatch|redirect_uri_mismatch/i.test(m))
      return new Error('Pengaturan login Google belum cocok dengan alamat situs ini. Hubungi pengelola toko.');
    if (/rate limit|too many|over_email_send_rate_limit|security purposes/i.test(m))
      return new Error('Terlalu sering meminta kode. Tunggu sebentar lalu coba lagi.');
    if (/expired|invalid/i.test(m) && /token|otp|code/i.test(m))
      return new Error('Kode salah atau sudah kedaluwarsa. Minta kode baru lalu coba lagi.');
    return new Error('Login belum berhasil. Coba lagi sebentar lagi.');   /* pesan teknis mentah tidak ditampilkan ke user */
  };

  /* Pindah ke halaman login penyedia (Google/Facebook/Apple/Microsoft/ChatGPT) lalu kembali ke halaman ini. */
  api.masukProvider = async nama => {
    const provider = (typeof NAMA_PROVIDER_SB !== 'undefined' && NAMA_PROVIDER_SB[nama]) || nama;
    api.tandai();
    if (nama === 'google' && api.dalamAplikasi()) { api.onGalat(new Error(PESAN_APLIKASI)); return; }
    const options = { redirectTo: alamatKembali() };
    if (nama === 'google') options.queryParams = { prompt: 'select_account' };
    if (nama === 'microsoft' || nama === 'facebook') options.scopes = 'email';   /* Microsoft (azure) wajib meminta scope email */
    const { error } = await sb.auth.signInWithOAuth({ provider, options });
    if (error) { api.hapusTanda(); api.onGalat(api.ramahGalat(error, nama)); }
  };

  /* Cadangan terakhir untuk Google (dipakai juga oleh admin.html). */
  api.masukOauth = () => api.masukProvider('google');

  /* Email tanpa kata sandi: Supabase mengirim kode (dan/atau tautan) ke email. */
  api.kirimKode = async email => {
    const { error } = await sb.auth.signInWithOtp({
      email, options: { shouldCreateUser: true, emailRedirectTo: alamatKembali() }
    });
    if (error) throw api.ramahGalat(error, 'email');
  };
  api.verifikasiKode = async (email, kode) => {
    api.tandai();
    const { error } = await sb.auth.verifyOtp({ email, token: kode, type: 'email' });
    if (error) { api.hapusTanda(); throw api.ramahGalat(error, 'email'); }
  };

  /* Peran akun ditentukan DATABASE (get_my_role, cadangan is_admin). Email admin TIDAK ada di kode.
     Hasil: 'user' | 'admin' | 'owner', atau null bila gagal diperiksa (jaringan/server).
     Hasil ini dibungkus objek Sesi oleh script.js. Peran ditulis ke Console untuk diagnosa. */
  api.cekPeran = async () => {
    for (let i = 0; i < 3; i++) {
      try {
        const r = await sb.rpc('get_my_role');
        if (!r.error && typeof r.data === 'string') { console.info('[TEKNOA] peran akun:', r.data); return r.data; }
        const a = await sb.rpc('is_admin');
        if (!a.error) { console.info('[TEKNOA] is_admin:', a.data); return a.data === true ? 'admin' : 'user'; }
        console.warn('[TEKNOA] cek admin gagal:', (r.error && r.error.message) || '', (a.error && a.error.message) || '');
      } catch (e) { console.warn('[TEKNOA] cek admin error:', e); }
      await new Promise(r => setTimeout(r, 400 * (i + 1)));
    }
    return null;   /* gagal diperiksa (jaringan/server) -- BEDA dengan 'user' (memang bukan admin) */
  };

  /* Versi ringkas: true/false, atau null bila gagal diperiksa */
  api.cekAdmin = async () => {
    const p = await api.cekPeran();
    return p === null ? null : (p === 'admin' || p === 'owner');
  };

  api.keluar = async () => {
    try { if (gsiAda()) google.accounts.id.disableAutoSelect(); } catch (e) {}
    api.hapusTanda();
    api.keluarSengaja = true;
    return sb.auth.signOut();
  };

  return api;
})();
