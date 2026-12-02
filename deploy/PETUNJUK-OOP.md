# Petunjuk Pemasangan & Peta OOP (TEKNOA.ID)

## 1. Hapus dan timpa file
- HAPUS: `oop.js`
- FILE BARU (root): `hero.js`, `produk.js`, `realtime.js`
- FILE BARU (admin/): `media.js`
- TIMPA: `script.js`, `auth.js`, `admin/admin.js`

## 2. Urutan script (WAJIB)
Halaman utama (`index.html` / `home.blade.php`):
```
supabase-config.js
auth.js
hero.js
produk.js
realtime.js
script.js
akun.js, navbar.js, tangan.js
```
Panel admin (`admin/index.html` / `admin/index.blade.php`):
```
supabase-config.js
admin-auth.js
realtime.js      (../realtime.js)
media.js
admin.js
```
Di Laravel, ganti `src="..."` dengan `{{ asset('...') }}` sesuai cara yang sudah dipakai di blade kalian.

## 3. Peta 6 konsep OOP ke 5 tugas
| Tugas | Konsep | Kelas | File |
|---|---|---|---|
| 1 Halaman depan | Class & Object | HeroSlider | hero.js |
| 2 Katalog & keranjang | Inheritance + Overriding | Produk -> LaptopBekas / LaptopBaru | produk.js |
| 3 Login & akun | Encapsulation | Sesi | auth.js (bagian atas) |
| 4 Panel admin | Overloading | PenyimpanMedia | admin/media.js |
| 5 Realtime | Constructor | PendengarRealtime | realtime.js |

## 4. Demo cepat di Console browser (untuk presentasi)
Tugas 2: `PRODUK[0].infoKondisi()` lalu `PRODUK[0] instanceof Produk`
Tugas 3: `SESI.peran` (bisa dibaca), lalu `SESI.peran = 'admin'` (ditolak dengan error)
Tugas 5: `realtimeToko.aktif` (true bila langganan menyala)
Tugas 1: `hero.idx` dan `hero.keSlide(1)`
