# Draf Template WhatsApp UNISA Bandung

**Ketujuh draf di bawah sudah dimasukkan ke aplikasi** (menu Template → bagian "Draf Template"). Begitu API key
Kirimdev dan phone_number_id terpasang, tekan **Sinkron sekarang**: aplikasi mengajukan draf ke Meta lewat
Kirimdev (`POST /{phone_number_id}/templates`), lalu mengambil statusnya. Template berstatus "Menunggu
persetujuan" sampai Meta menyetujui (biasanya beberapa menit sampai 24 jam); sinkron otomatis tiap jam
memperbarui statusnya. Draf yang ditolak saat diajukan tampil dengan alasannya dan dicoba lagi pada sinkron
berikutnya.

Pada Template Marketing, kalimat "Balas STOP bila tidak ingin menerima promosi lagi." dijadikan **footer**
(baris kecil di bawah pesan), sesuai format Meta.

Bila isi draf perlu diubah sebelum diajukan, kabari Claude (draf belum bisa diedit dari aplikasi).

Disusun 1 Desember 2026 dari informasi resmi UNISA Bandung (situs PMB dan universitas).

## Aturan singkat dari Meta

- **Marketing**: promosi, ajakan mendaftar, info beasiswa. Hanya untuk Kontak yang **Setuju** (Kampanye Promosi).
  Biaya per pesan lebih mahal.
- **Utility**: informasi untuk orang yang sudah berurusan dengan kampus (calon yang sudah mendaftar,
  mahasiswa baru): jadwal registrasi ulang, tes kesehatan, orientasi. Bila isinya terdengar promosi, Meta
  bisa mengubah kategorinya menjadi Marketing.
- Variabel ditulis `{{1}}`, `{{2}}`, … berurutan. Jangan memulai atau mengakhiri pesan dengan variabel, dan
  jangan menaruh dua variabel berdampingan.
- Saat mengajukan, Meta meminta **contoh isi** tiap variabel (kolom "sample").
- Nama Template: huruf kecil, angka, dan garis bawah saja. Bahasa: Indonesian (`id`).

Pemetaan variabel di aplikasi (menu Kampanye): Nama Kontak, Program Studi, Angkatan, atau teks tetap.

---

## 1. `pmb_info_pendaftaran` · Marketing

```
Assalamu'alaikum Kak {{1}} 👋

Pendaftaran mahasiswa baru Universitas 'Aisyiyah Bandung {{2}} sudah dibuka. Pilihan program studi: S1 Ilmu Keperawatan, S1 Kebidanan, S1 Desain Komunikasi Visual, S1 Pariwisata, dan S1 Perdagangan Internasional, dengan jalur PMDK Rapor, UTBK, Ijazah, KIP Kuliah, dan Tahfidz.

Mau tahu biaya, syarat, atau jalur yang cocok? Balas saja pesan ini, kami bantu.

Balas STOP bila tidak ingin menerima info promosi lagi.
```

| Variabel | Isi di aplikasi | Contoh untuk Meta |
|---|---|---|
| `{{1}}` | Nama Kontak (pengganti: "Sahabat UNISA") | Ayu |
| `{{2}}` | Teks tetap, mis. "Tahun Akademik 2027/2028 Gelombang 1" | Tahun Akademik 2027/2028 Gelombang 1 |

## 2. `pmb_info_prodi` · Marketing

```
Halo Kak {{1}}, terima kasih sudah tertarik kuliah di {{2}} UNISA Bandung 😊

Pendaftaran {{3}} sedang dibuka. Kami bisa bantu jelaskan biaya, persyaratan, dan jalur masuk yang sesuai.

Silakan balas pesan ini untuk bertanya.
Balas STOP bila tidak ingin menerima info promosi lagi.
```

| Variabel | Isi di aplikasi | Contoh |
|---|---|---|
| `{{1}}` | Nama Kontak | Ayu |
| `{{2}}` | Program Studi (pengganti: "program studi pilihan Kakak") | S1 Kebidanan |
| `{{3}}` | Teks tetap (gelombang dan tanggal) | Gelombang 1 sampai 22 Februari |

## 3. `pmb_pengingat_batas` · Marketing

```
Halo Kak {{1}}, sekadar mengingatkan: pendaftaran mahasiswa baru UNISA Bandung {{2}} ditutup pada {{3}}.

Daftar online di portal resmi PMB, atau balas pesan ini bila butuh bantuan mengisi formulir.

Balas STOP bila tidak ingin menerima info promosi lagi.
```

## 4. `pmb_info_beasiswa` · Marketing

```
Halo Kak {{1}}, UNISA Bandung membuka jalur beasiswa untuk calon mahasiswa baru:

• KIP Kuliah: bantuan pemerintah untuk biaya pendidikan dan biaya hidup
• Jalur Tahfidz: beasiswa bagi penghafal Al-Qur'an

Pendaftaran {{2}}. Balas pesan ini untuk tahu syarat dan dokumen yang perlu disiapkan.

Balas STOP bila tidak ingin menerima info promosi lagi.
```

## 5. `maba_registrasi_ulang` · Utility

```
Halo {{1}}, selamat! Anda dinyatakan lulus seleksi mahasiswa baru Universitas 'Aisyiyah Bandung.

Registrasi ulang dibuka sampai {{2}}. Pembayaran melalui kanal resmi (Bank Mega Syariah, Indomaret, Shopee, atau Tokopedia) sesuai tagihan di akun PMB Anda.

Ada pertanyaan? Balas pesan ini.
```

## 6. `maba_tes_kesehatan` · Utility

```
Halo {{1}}, batas pengumpulan hasil tes kesehatan untuk pendaftaran Program Studi {{2}} adalah {{3}}.

Tes meliputi foto thorax dan tes darah HbsAg. Bila tes di luar Kota Bandung, kirim hasilnya melalui chat ini.
```

## 7. `maba_info_orientasi` · Utility

```
Halo {{1}}, berikut informasi masa orientasi mahasiswa baru Universitas 'Aisyiyah Bandung:

Tanggal: {{2}}
Tempat: {{3}}

Mohon hadir tepat waktu. Informasi lengkap juga tersedia di akun PMB Anda.
```

---

## Yang perlu dikonfirmasi ke atasan sebelum diajukan

1. Gelombang, tanggal, dan tahun akademik PMB 2027/2028 (belum ada di situs resmi per 1 Desember 2026).
2. Apakah Template Marketing memakai salam pembuka "Assalamu'alaikum".
3. Siapa yang menerima Template Utility (calon yang sudah mendaftar di portal, atau mahasiswa baru yang
   lulus). Data mereka perlu masuk ke menu Kontak dulu, misalnya lewat Impor.
