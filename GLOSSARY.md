# UNISA WhatsApp Hub

Sistem komunikasi WhatsApp resmi Universitas 'Aisyiyah Bandung untuk mempromosikan kampus kepada calon mahasiswa dan mengirim informasi kepada mahasiswa baru, dengan balasan otomatis oleh AI dan pengalihan ke staf.

## Orang

**Kontak**:
Satu nomor WhatsApp beserta identitas pemiliknya yang dapat menerima **Kampanye** dan memiliki **Percakapan**.
_Hindari_: Customer, pelanggan, lead, user

**Calon Mahasiswa**:
**Kontak** yang menjadi sasaran promosi kampus dan Penerimaan Mahasiswa Baru, dengan **Program Studi** yang diminati.
_Hindari_: Prospek, pembeli, calon pendaftar

**Mahasiswa Baru**:
**Kontak** yang sudah diterima di UNISA pada suatu **Angkatan** dan **Program Studi**, dan menjadi sasaran **Kampanye Informasi**.
_Hindari_: Maba (dalam dokumen), mahasiswa (tanpa keterangan)

**Kontak Belum Dikenal**:
**Kontak** yang pertama kali menghubungi nomor WhatsApp UNISA dan belum ditentukan apakah ia **Calon Mahasiswa** atau **Mahasiswa Baru**.
_Hindari_: Unknown, anonim

**Admin**:
Pengguna aplikasi dari pihak UNISA yang mengelola **Kontak**, **Kampanye**, **Knowledge Base**, pengaturan AI, dan pengguna lain.
_Hindari_: Superuser, operator

**Staf CS**:
Pengguna aplikasi dari pihak UNISA yang menangani **Percakapan** setelah **Pengalihan ke Staf**.
_Hindari_: Agen, CS bot, operator

## Data Akademik

**Program Studi**:
Program pendidikan di UNISA (misal S1 Keperawatan) yang dipakai untuk mengelompokkan **Kontak** dan dijelaskan di **Knowledge Base**.
_Hindari_: Jurusan, prodi (dalam dokumen), produk

**Angkatan**:
Tahun masuk **Mahasiswa Baru**, dipakai untuk menargetkan **Kampanye Informasi**.
_Hindari_: Tahun ajaran, batch

## Persetujuan

**Persetujuan**:
Izin tercatat dari **Kontak** untuk menerima pesan promosi dari UNISA, beserta kapan dan dari mana izin itu diperoleh.
_Hindari_: Opt-in (dalam UI), langganan

**Berhenti Berlangganan**:
Keadaan **Kontak** yang menolak menerima **Kampanye Promosi**, baik karena mengirim **Kata Kunci Berhenti** maupun karena ditandai oleh WhatsApp.
_Hindari_: Unsubscribe, blokir, opt-out (dalam UI)

**Kata Kunci Berhenti**:
Pesan utuh dari **Kontak** (misal "STOP" atau "BERHENTI") yang membuatnya **Berhenti Berlangganan**.
_Hindari_: Stop word

**Penghapusan Data Kontak**:
Penghapusan permanen sebuah **Kontak** beserta seluruh **Percakapan** dan pesannya atas permintaan pemilik data.
_Hindari_: Arsip, nonaktifkan kontak

## Pesan Keluar

**Template**:
Format pesan yang sudah disetujui Meta dan wajib dipakai untuk memulai pesan ke **Kontak** di luar **Jendela Layanan**.
_Hindari_: Format pesan, draft pesan

**Kampanye**:
Pengiriman satu **Template** kepada sekumpulan **Kontak** yang dipilih oleh **Filter Audiens**, sekarang atau pada jadwal tertentu.
_Hindari_: Broadcast, blast, siaran

**Kampanye Promosi**:
**Kampanye** yang mempromosikan kampus kepada **Calon Mahasiswa** dan hanya boleh dikirim ke **Kontak** dengan **Persetujuan**.
_Hindari_: Iklan, marketing blast

**Kampanye Informasi**:
**Kampanye** yang menyampaikan informasi kepada **Mahasiswa Baru** dan tidak dikirim ke **Kontak** yang **Berhenti Berlangganan**.
_Hindari_: Pengumuman massal, notifikasi

**Filter Audiens**:
Kriteria (jenis **Kontak**, **Program Studi**, **Angkatan**, label, atau pilihan manual) yang menentukan siapa penerima sebuah **Kampanye**.
_Hindari_: Segmen, target list

**Penerima Kampanye**:
Satu **Kontak** di dalam satu **Kampanye**, beserta status pengiriman pesannya.
_Hindari_: Recipient, peserta

**Brief Kampanye**:
Ringkasan isi dan tujuan sebuah **Kampanye** yang dipakai AI untuk memahami balasan terhadap **Kampanye** itu.
_Hindari_: Prompt kampanye, deskripsi

**Kirim Uji**:
Pengiriman sebuah **Kampanye** hanya ke nomor internal UNISA untuk memeriksa tampilannya, tanpa menghitungnya sebagai pengiriman **Kampanye**.
_Hindari_: Test blast, preview kirim

## Percakapan

**Percakapan**:
Seluruh rangkaian pesan antara satu **Kontak** dan nomor WhatsApp UNISA.
_Hindari_: Chat, tiket, thread

**Jendela Layanan**:
Masa 24 jam sejak pesan terakhir dari **Kontak**; hanya di dalamnya pesan bebas (bukan **Template**) boleh dikirim.
_Hindari_: Session window, jendela chat

**Atribusi Kampanye**:
Pengaitan balasan **Kontak** dengan **Kampanye** terakhir yang diterimanya dalam beberapa hari terakhir.
_Hindari_: Tracking, sumber balasan

**Mode AI**:
Keadaan **Percakapan** ketika balasan otomatis AI aktif.
_Hindari_: Bot mode, autopilot

**Pengalihan ke Staf**:
Perpindahan **Percakapan** dari **Mode AI** ke penanganan **Staf CS**, beserta alasannya.
_Hindari_: Handover (dalam UI), eskalasi, transfer

**Minat Mendaftar**:
Pernyataan **Calon Mahasiswa** bahwa ia ingin mendaftar ke UNISA, yang dijawab dengan **Link Pendaftaran**.
_Hindari_: Lead, pesanan, order

**Link Pendaftaran**:
Alamat situs pendaftaran online resmi UNISA yang dikirim kepada **Calon Mahasiswa** yang menyatakan **Minat Mendaftar**.
_Hindari_: Form daftar, link PMB (tanpa keterangan)

## Pengetahuan

**Knowledge Base**:
Kumpulan informasi resmi yang diisi **Admin** (deskripsi **Program Studi**, FAQ, catatan informasi) dan menjadi satu-satunya sumber fakta bagi AI.
_Hindari_: Database AI, training data

**Gaya Bahasa AI**:
Instruksi dari **Admin** tentang sapaan, nada, dan batasan jawaban AI.
_Hindari_: Persona, system prompt (dalam UI)
