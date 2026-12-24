# FlipPlay

FlipPlay adalah aplikasi katalog media dengan REST API Laravel 12 dan frontend JavaScript murni. Fitur mencakup autentikasi JWT, role `user`/`creator`, pencarian katalog, CRUD Creator Studio, koleksi pengguna, serta unggah cover.

## Struktur project

```text
flipplay-laravel-api/
├── app/
│   ├── Http/
│   │   ├── Controllers/Api/       # Endpoint autentikasi, media, dan koleksi
│   │   ├── Middleware/             # Pemeriksaan role, pemilik koleksi, dan bahasa API
│   │   ├── Requests/               # Validasi request API
│   │   └── Resources/              # Format respons API
│   └── Services/                   # Penerbitan dan validasi JWT
├── bootstrap/app.php               # Registrasi middleware aplikasi
├── config/jwt.php                  # Konfigurasi JWT
├── database/
│   ├── migrations/                 # Struktur tabel database
│   └── seeders/                    # Akun demo
├── lang/id/validation.php          # Pesan validasi bahasa Indonesia
├── postman/                        # Collection pengujian API
├── public/flipplay/
│   ├── app.js                      # Logika frontend dan integrasi API
│   ├── config.js                   # Base URL API
│   ├── index.html                  # Halaman frontend
│   └── styles.css                  # Tampilan frontend
├── routes/api.php                  # Definisi route REST API
├── tests/Feature/                  # Pengujian fitur API
├── .env.example                    # Contoh konfigurasi environment
└── README.md                       # Panduan penggunaan dan dokumentasi API
```

## Menjalankan aplikasi

1. Salin `.env.example` menjadi `.env`, lalu atur koneksi database. Untuk SQLite, pastikan ekstensi PHP `pdo_sqlite` aktif.
2. Jalankan `composer install`, `php artisan key:generate`, lalu `php artisan migrate --seed`.
3. Buat symbolic link file publik dengan `php artisan storage:link`.
4. Jalankan server dengan `php artisan serve`.
5. Buka frontend di `   `. Frontend berada di `public/flipplay` dan dilayani server Laravel yang sama; Live Server tidak diperlukan.

Base URL API dipusatkan di `public/flipplay/config.js` dan secara default mengikuti origin halaman (`/api`). Jika frontend dan backend dideploy pada origin berbeda, ubah konfigurasi tersebut dan sesuaikan CORS backend.

Pesan validasi API menggunakan bahasa Indonesia, dan kesalahan validasi ditampilkan pada field terkait di frontend.

JWT ditandatangani dengan `JWT_SECRET` jika diisi, atau `APP_KEY` sebagai fallback. Atur masa berlaku token (menit) melalui `JWT_TTL` (default `60`). Token yang logout akan dicabut dan tidak dapat digunakan kembali. Frontend menyimpan token JWT dan role dari respons API di `localStorage`, mengirim token sebagai Bearer pada protected request, lalu menghapus keduanya saat logout. Jika token dihapus, kedaluwarsa, atau ditolak dengan `401`, sesi dibersihkan dan pengguna diarahkan ke form login. Respons `403` ditampilkan sebagai pesan akses ditolak.

Registrasi dari frontend selalu membuat akun ber-role `user`. Halaman Creator Studio hanya ditampilkan untuk role `creator`; membuka `#creator-studio` tanpa sesi atau sebagai user akan diarahkan ke form login dengan pesan akses yang sesuai. Middleware API tetap menjadi pengaman akses sebenarnya. Seeder menyediakan akun demo berikut:

| Role | Email | Password |
| --- | --- | --- |
| User | `test@example.com` | `password` |
| Creator | `creator@flipplay.test` | `password` |

Akun user demo dibuat oleh `User::factory()` pada seeder; password factory adalah `password`. Atur `CREATOR_EMAIL` dan `CREATOR_PASSWORD` sebelum menjalankan seeder untuk mengganti kredensial demo creator. Jangan gunakan password demo pada lingkungan produksi.

Frontend menyediakan pencarian katalog untuk semua pengunjung. Akun user dapat menambahkan media ke koleksi pribadi, memperbarui status/progres/rating, dan menghapusnya. Creator tidak mendapat akses ke fitur koleksi; creator hanya mengelola media melalui Creator Studio.

## Dokumentasi endpoint API

Semua endpoint menerima dan mengembalikan JSON, kecuali unggah thumbnail yang menggunakan `multipart/form-data`. Protected endpoint membutuhkan header `Authorization: Bearer <token>`.

### Autentikasi

| Method | Endpoint | Auth | Role | Deskripsi |
| --- | --- | --- | --- | --- |
| POST | `/api/auth/register` | Tidak | Publik | Registrasi akun baru; role selalu `user` |
| POST | `/api/auth/login` | Tidak | Publik | Login dan menerbitkan JWT |
| GET | `/api/auth/me` | Bearer | User/Creator | Membaca profil pengguna aktif |
| POST | `/api/auth/logout` | Bearer | User/Creator | Mencabut token aktif |

### Katalog publik

| Method | Endpoint | Auth | Role | Deskripsi |
| --- | --- | --- | --- | --- |
| GET | `/api/media` | Tidak | Publik | Menampilkan katalog; mendukung query `search` atau `title` |
| GET | `/api/media/{medium}` | Tidak | Publik | Menampilkan detail media |

### Creator Studio

Semua endpoint berikut memerlukan JWT dan role `creator`. Request tanpa token menerima `401`; role selain creator menerima `403`.

| Method | Endpoint | Auth | Role | Deskripsi |
| --- | --- | --- | --- | --- |
| GET | `/api/creator/media` | Bearer | Creator | Menampilkan/mencari daftar media Studio dengan query `search` atau `title` |
| POST | `/api/creator/media` | Bearer | Creator | Membuat media dan dapat mengunggah thumbnail |
| GET | `/api/creator/media/{medium}` | Bearer | Creator | Menampilkan detail media Studio |
| PUT/PATCH | `/api/creator/media/{medium}` | Bearer | Creator | Memperbarui data media atau thumbnail |
| DELETE | `/api/creator/media/{medium}` | Bearer | Creator | Menghapus media |

Field media: `title`, `type`, `genre`, `release_year`, `total_episodes_or_chapters`, `status`, `rating`, `synopsis`, dan `thumbnail`. File thumbnail opsional berupa JPG, JPEG, PNG, atau WEBP maksimum 2048 KB. File disimpan di disk `public`; respons mengembalikan `thumbnail_url` yang ditampilkan pada katalog.

### Koleksi pengguna

Semua endpoint koleksi memerlukan JWT, role `user`, dan hanya pemilik akun pada `{user}` yang diizinkan. Creator menerima `403` meskipun mencoba mengakses koleksinya sendiri.

| Method | Endpoint | Auth | Role | Deskripsi |
| --- | --- | --- | --- | --- |
| GET | `/api/users/{user}/collection` | Bearer | User pemilik akun | Menampilkan koleksi pengguna |
| POST | `/api/users/{user}/collection` | Bearer | User pemilik akun | Menambahkan media ke koleksi |
| PATCH | `/api/users/{user}/collection/{media}` | Bearer | User pemilik akun | Memperbarui status/progres koleksi |
| DELETE | `/api/users/{user}/collection/{media}` | Bearer | User pemilik akun | Menghapus media dari koleksi |

## Pengujian dan Postman

- Jalankan pengujian otomatis dengan `php artisan test` (SQLite memerlukan ekstensi PHP `pdo_sqlite`).
- Import `postman/FlipPlay API.postman_collection.json` ke Postman.
- Atur `baseUrl`, `creatorEmail`, dan `creatorPassword` pada collection variables. Jalankan request berurutan; collection menyimpan token dan ID dari respons sebelumnya.
- Pada request upload thumbnail sukses, pilih file gambar di bagian form-data. Untuk menguji validasi `422`, pilih file non-gambar pada request upload invalid.

Test fitur meliputi registrasi, login, akses profil, logout dan pencabutan token, penolakan RBAC, CRUD creator, validasi unggahan, katalog publik, serta pembatasan koleksi berdasarkan role user dan pemilik akun.
