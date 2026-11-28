# PRD: UNISA WhatsApp Hub — Promosi Kampus & Informasi Mahasiswa Baru via WhatsApp

> Sumber: rekaman meeting "Perekaman standar 2" (28 November 2026) + wawancara lanjutan dengan pemilik project.
> Disusun dengan skill `write-a-prd` dan diperkaya dengan `to-spec` (mattpocock/skills).
> Istilah mengikuti `GLOSSARY.md`; keputusan yang sulit dibatalkan dicatat di `docs/adr/`.
> Nama aplikasi masih nama kerja (lihat Further Notes).

## Problem Statement

Universitas 'Aisyiyah Bandung (UNISA) perlu menjangkau dua kelompok lewat WhatsApp: **Calon Mahasiswa**, untuk mempromosikan kampus dan Penerimaan Mahasiswa Baru (PMB), dan **Mahasiswa Baru**, untuk mengirim informasi penting seperti daftar ulang, orientasi, dan jadwal akademik. Saat ini tidak ada sistem yang bisa mengirim pesan massal secara resmi, aman dari pemblokiran nomor, dan sekaligus menjawab setiap balasan dengan cepat. Menjawab pertanyaan satu per satu secara manual memakan waktu staf. Balasan yang lambat atau tidak nyambung ("ini siapa?") membuat Calon Mahasiswa kehilangan minat. Platform WhatsApp Web tidak resmi memang murah, tetapi dinilai kurang aman dan tidak stabil untuk dipakai institusi.

## Solution

Aplikasi web **UNISA WhatsApp Hub** yang terhubung ke WhatsApp Business resmi melalui Business Service Provider **Kirimdev** (Kirim.dev) (ADR 0001). Admin mengelola Kontak, membuat **Kampanye** dari Template yang sudah disetujui Meta, menargetkannya dengan **Filter Audiens** (jenis Kontak, Program Studi, Angkatan, label), lalu mengirimnya sekarang atau menjadwalkannya. Aplikasi mengirim Template ke setiap Penerima Kampanye lewat API Kirimdev dengan laju aman (ADR 0002), lalu memantau status pengiriman lewat webhook.

Ketika Kontak membalas, AI (via OpenRouter) membalas otomatis dan kontekstual. AI tahu Kampanye mana yang sedang dibalas (**Atribusi Kampanye**), membaca riwayat **Percakapan**, dan hanya menjawab dari **Knowledge Base** yang diisi Admin. Bila Calon Mahasiswa menyatakan **Minat Mendaftar**, sistem mengirim **Link Pendaftaran** resmi; pendaftaran sendiri terjadi di sistem PMB (ADR 0005). Bila AI ragu, Kontak minta bicara dengan manusia, ada keluhan, atau pertanyaannya menyangkut data pribadi, terjadi **Pengalihan ke Staf** ke inbox Staf CS.

**Tech Stack:**
- Frontend: Next.js (App Router), Tailwind CSS, shadcn/ui
- Backend: Supabase (Postgres, Auth email & password, Row Level Security, Realtime, Cron)
- Pekerjaan latar belakang: antrian Postgres + endpoint job runner yang dipicu Supabase Cron (ADR 0003)
- Package manager: pnpm · Test: Vitest
- Kolaborasi & CI: GitHub (repo `RonaKaali/WHATSAPP-SHARE-UNISA`) + GitHub Actions
- Deployment: Vercel (deploy otomatis dari GitHub) sekarang → VPS UNISA (Node + PM2 + Nginx + Let's Encrypt) nanti; tanpa Docker (ADR 0004)
- Integrasi: Kirimdev WhatsApp Cloud API (REST + webhook), OpenRouter Chat Completions API
- Warna (palet UNISA Bandung): Primary `#008F5A` · Primary Dark `#005F3D` · Deep Forest `#173B2E` · Accent Lime `#D7E83F` · Accent Gold `#D6B342` · Surface `#F3FBF7` / `#EAF7F0` · Border `#D3E9DD` / `#E8ECEF` · Teks `#27343D` / `#6E7A82`

## User Stories

### Autentikasi & Pengguna

1. Sebagai Admin, saya ingin login dengan email dan password, agar akses aplikasi aman.
2. Sebagai Staf CS, saya ingin login dengan email dan password, agar bisa menangani Percakapan yang dialihkan ke saya.
3. Sebagai Admin, saya ingin mengundang pengguna baru dengan email dan menentukan perannya (Admin atau Staf CS), agar onboarding tim terpusat.
4. Sebagai Admin, saya ingin menonaktifkan akun pengguna, agar orang yang sudah tidak bertugas tidak bisa mengakses data Kontak.
5. Sebagai pengguna, saya ingin mereset password lewat email, agar bisa masuk lagi bila lupa.
6. Sebagai Staf CS, saya ingin hanya melihat menu Inbox, Kontak, dan Dashboard ringkas, agar tampilan fokus pada tugas saya.
7. Sebagai sistem, saya ingin menolak setiap akses ke halaman dan data tanpa sesi yang valid, agar data Kontak tidak bocor.
8. Sebagai sistem, saya ingin selalu menyisakan minimal satu Admin aktif (Admin tidak bisa menonaktifkan atau menurunkan peran dirinya sendiri), agar aplikasi tidak terkunci tanpa pengelola.
9. Sebagai sistem, saya ingin Percakapan yang dipegang Staf CS yang dinonaktifkan kembali ke antrian "Menunggu staf", agar Kontak tidak terabaikan.

### Kontak

10. Sebagai Admin, saya ingin mengimpor Kontak dari file CSV/Excel (nama, nomor WhatsApp, jenis Kontak, Program Studi, Angkatan, label, tanggal & sumber Persetujuan), agar daftar penerima cepat terisi.
11. Sebagai Admin, saya ingin melihat pratinjau impor beserta baris yang ditolak (nomor tidak valid, duplikat, jenis tidak dikenal, Program Studi tidak dikenal, Angkatan bukan tahun), agar data yang masuk bersih.
12. Sebagai Admin, saya ingin memilih apakah baris duplikat dilewati atau memperbarui Kontak yang sudah ada, agar impor ulang file yang diperbarui tidak membuat data ganda.
13. Sebagai Admin, saya ingin nomor otomatis dinormalisasi ke format internasional (misal `0812…` menjadi `+62812…`), agar tidak ada Kontak ganda karena beda format.
14. Sebagai Admin, saya ingin menambah dan mengedit Kontak satu per satu, agar bisa memperbaiki data tanpa impor ulang.
15. Sebagai sistem, saya ingin otomatis membuat Kontak Belum Dikenal ketika nomor baru mengirim pesan, agar setiap Percakapan punya Kontak.
16. Sebagai Staf CS, saya ingin mengubah jenis Kontak Belum Dikenal menjadi Calon Mahasiswa atau Mahasiswa Baru setelah mengetahuinya dari Percakapan, agar Kontak itu bisa ditargetkan Kampanye berikutnya.
17. Sebagai Admin, saya ingin setiap Kontak punya jenis, Program Studi (diminati untuk Calon Mahasiswa, diterima untuk Mahasiswa Baru), dan Angkatan, agar informasi bisa ditargetkan dengan tepat.
18. Sebagai Admin, saya ingin memberi label tambahan pada Kontak (misal "Peserta Expo Kampus", "Jalur Prestasi"), agar bisa menargetkan kelompok di luar kolom tetap.
19. Sebagai Admin, saya ingin mencari dan memfilter Kontak berdasarkan nama, nomor, jenis, Program Studi, Angkatan, label, dan status Persetujuan, agar mudah menemukan Kontak tertentu.
20. Sebagai sistem, saya ingin menandai Kontak Berhenti Berlangganan ketika ia mengirim Kata Kunci Berhenti, agar ia tidak lagi menerima Kampanye Promosi.
21. Sebagai sistem, saya ingin menandai Kontak Berhenti Berlangganan ketika WhatsApp menolak pesan promosi karena Kontak itu sudah menolak marketing, agar Kampanye berikutnya tidak gagal lagi.
22. Sebagai Admin, saya ingin melihat status Persetujuan setiap Kontak (Setuju, Berhenti Berlangganan, Belum ada data), agar Kampanye Promosi hanya dikirim ke yang sudah setuju.
23. Sebagai Admin, saya ingin mencatat Persetujuan baru (tanggal & sumber) untuk Kontak yang sebelumnya Berhenti Berlangganan lalu meminta dikirimi lagi, agar perubahan itu punya bukti.
24. Sebagai Staf CS, saya ingin melihat profil Kontak beserta riwayat Percakapan dan Kampanye yang pernah diterimanya, agar punya konteks sebelum membalas.
25. Sebagai Admin, saya ingin melakukan Penghapusan Data Kontak (Kontak, Percakapan, dan pesannya) atas permintaan pemilik data, dengan konfirmasi ketik ulang nomornya, agar UNISA memenuhi hak hapus menurut UU Pelindungan Data Pribadi.
26. Sebagai sistem, saya ingin mencatat setiap Penghapusan Data Kontak (siapa, kapan) tanpa menyimpan nomor atau nama yang dihapus, agar ada jejak audit tanpa menyimpan ulang data pribadi.
27. Sebagai sistem, saya ingin memperlakukan pesan dari nomor yang datanya sudah dihapus sebagai Kontak Belum Dikenal baru, agar penghapusan tidak merusak penerimaan pesan.

### Program Studi

28. Sebagai Admin, saya ingin mengelola daftar Program Studi (nama, jenjang, fakultas, aktif/nonaktif), agar kolom Program Studi Kontak, Filter Audiens, dan jawaban AI memakai daftar yang sama.
29. Sebagai sistem, saya ingin Program Studi nonaktif tidak muncul di pilihan baru tetapi tetap tampil pada Kontak lama, agar data historis tidak hilang.

### Template

30. Sebagai Admin, saya ingin aplikasi menarik daftar Template yang sudah disetujui dari Kirimdev, agar Kampanye hanya memakai Template yang sah.
31. Sebagai Admin, saya ingin melihat isi, bahasa, kategori (Marketing/Utility), dan jumlah variabel setiap Template, agar tahu data apa yang perlu diisi.
32. Sebagai Admin, saya ingin menyinkronkan ulang Template secara manual setelah membuat Template baru di dashboard Kirimdev, agar Template baru langsung bisa dipakai.
33. Sebagai sistem, saya ingin menyembunyikan Template yang tidak lagi disetujui dari pilihan Kampanye baru, agar pengiriman tidak gagal.
34. Sebagai sistem, saya ingin tetap menyimpan data Template lama bila sinkron gagal, agar Kampanye yang sudah disusun tidak rusak karena gangguan sementara.

### Kampanye: Penyusunan

35. Sebagai Admin, saya ingin membuat Kampanye dengan nama, jenis (Kampanye Promosi atau Kampanye Informasi), Template, dan Filter Audiens, agar pesan sampai ke orang yang tepat.
36. Sebagai Admin, saya ingin menggabungkan kriteria Filter Audiens (misal Mahasiswa Baru + S1 Keperawatan + Angkatan 2027), agar informasi daftar ulang hanya sampai ke kelompok yang tepat.
37. Sebagai Admin, saya ingin memetakan variabel Template ke data Kontak (misal `{{1}}` = nama, `{{2}}` = Program Studi) atau ke teks tetap, agar pesan terasa personal.
38. Sebagai Admin, saya ingin menentukan teks pengganti bila data Kontak untuk suatu variabel kosong (misal nama kosong → "Sahabat UNISA"), agar tidak ada pesan dengan isian kosong.
39. Sebagai Admin, saya ingin menulis Brief Kampanye (isi promosi atau informasi, tanggal penting, tujuan), agar AI tahu konteks ketika Kontak membalas.
40. Sebagai Admin, saya ingin menyimpan Kampanye sebagai draft dan melanjutkannya nanti, agar penyusunan tidak harus selesai sekali duduk.
41. Sebagai Admin, saya ingin melihat pratinjau pesan untuk Kontak contoh dan jumlah penerima final, beserta jumlah yang dikecualikan dan alasannya, agar tidak salah kirim.
42. Sebagai sistem, saya ingin Kampanye Promosi hanya menyasar Kontak dengan Persetujuan dan Kampanye Informasi tidak menyasar Kontak yang Berhenti Berlangganan, agar kualitas nomor bisnis terjaga.
43. Sebagai sistem, saya ingin menolak pengiriman Kampanye yang tidak punya penerima atau variabelnya belum lengkap, agar tidak ada pengiriman kosong atau rusak.
44. Sebagai Admin, saya ingin melihat peringatan bila jumlah penerima melebihi batas harian WhatsApp yang diatur, agar saya bisa membagi Kampanye.
45. Sebagai Admin, saya ingin melihat peringatan bila Kampanye Informasi memakai Template kategori Marketing, agar saya sadar biayanya lebih tinggi dan aturan Persetujuan berbeda.
46. Sebagai Admin, saya ingin melakukan Kirim Uji ke 1–5 nomor internal, agar bisa memeriksa tampilannya di WhatsApp.

### Kampanye: Pengiriman & Pemantauan

47. Sebagai Admin, saya ingin mengirim Kampanye sekarang atau menjadwalkannya pada tanggal dan jam tertentu (WIB), agar pesan sampai di waktu yang tepat.
48. Sebagai Admin, saya ingin membatalkan Kampanye terjadwal sebelum mulai, agar jadwal yang salah tidak terkirim.
49. Sebagai sistem, saya ingin membekukan daftar Penerima Kampanye saat Kampanye mulai, agar perubahan Kontak setelahnya tidak mengubah siapa yang dikirimi, kecuali Kontak yang Berhenti Berlangganan sebelum gilirannya, yang dilewati.
50. Sebagai sistem, saya ingin mengirim pesan dengan laju terbatas sesuai batas paket Kirimdev, agar tidak terkena rate limit.
51. Sebagai Admin, saya ingin menjeda, melanjutkan, dan membatalkan Kampanye yang sedang berjalan, agar bisa menghentikan kesalahan secepatnya.
52. Sebagai sistem, saya ingin menjeda Kampanye otomatis dan memberi tahu Admin bila Template-nya berhenti disetujui di tengah pengiriman, agar sisa penerima tidak gagal semua.
53. Sebagai sistem, saya ingin Kampanye yang sudah mulai tidak bisa diubah Template, variabel, atau Filter Audiens-nya, agar laporan sesuai dengan apa yang benar-benar dikirim.
54. Sebagai Admin, saya ingin melihat progres Kampanye secara langsung (antre, terkirim, diterima, dibaca, gagal, dibalas), agar tahu performanya.
55. Sebagai Admin, saya ingin melihat dan mengunduh daftar Penerima Kampanye yang gagal beserta alasannya (nomor tidak terdaftar di WhatsApp, Berhenti Berlangganan, batas harian habis), agar bisa memperbaiki penyebabnya.
56. Sebagai Admin, saya ingin mengirim ulang hanya ke penerima yang gagal karena alasan sementara setelah penyebabnya teratasi, agar tidak mengirim dobel ke yang sudah menerima.
57. Sebagai sistem, saya ingin setiap Penerima Kampanye dikirimi paling banyak sekali walaupun job runner berjalan bersamaan, terhenti di tengah, atau request ke Kirimdev diulang, agar tidak ada pesan ganda.
58. Sebagai sistem, saya ingin menandai Kampanye selesai ketika tidak ada lagi penerima yang menunggu, agar statusnya akurat.

### Webhook & Pesan Masuk

59. Sebagai sistem, saya ingin hanya menerima event webhook Kirimdev yang tanda tangannya valid dan timestamp-nya masih baru, agar tidak ada event palsu.
60. Sebagai sistem, saya ingin mengabaikan event yang sudah pernah diterima (berdasarkan ID event), agar retry dari Kirimdev tidak menghasilkan balasan ganda.
61. Sebagai sistem, saya ingin membalas webhook secepatnya lalu memproses event di latar belakang, agar tidak melewati batas waktu 10 detik Kirimdev.
62. Sebagai sistem, saya ingin memperbarui status setiap pesan keluar (terkirim, diterima, dibaca, gagal) dari event status walaupun urutan event acak, agar statistik Kampanye akurat.
63. Sebagai sistem, saya ingin menyimpan setiap pesan masuk (teks, dan penanda untuk gambar, dokumen, audio, lokasi) ke Percakapan yang benar, agar riwayat lengkap.
64. Sebagai sistem, saya ingin mencatat waktu pesan masuk terakhir setiap Kontak, agar tahu apakah Jendela Layanan masih terbuka.
65. Sebagai sistem, saya ingin mengaitkan balasan dengan Kampanye terakhir yang diterima Kontak itu dalam 7 hari terakhir (Atribusi Kampanye), agar AI dan laporan tahu balasan itu untuk Kampanye apa.
66. Sebagai sistem, saya ingin menandai dan menyimpan event yang gagal diproses beserta error-nya, agar masalah bisa ditelusuri dan diproses ulang.
67. Sebagai sistem, saya ingin mengabaikan dengan aman event untuk nomor WhatsApp bisnis yang tidak dikenal, agar konfigurasi yang salah tidak membuat error berulang.

### Balasan AI Otomatis

68. Sebagai Calon Mahasiswa, saya ingin pertanyaan saya tentang kampus (Program Studi, biaya, jadwal PMB, beasiswa) dijawab dalam hitungan detik dan nyambung dengan promosi yang saya terima, agar saya tidak merasa bicara dengan orang asing.
69. Sebagai Mahasiswa Baru, saya ingin pertanyaan saya tentang informasi yang dikirim (daftar ulang, orientasi, jadwal) dijawab cepat dan sesuai konteks pesan yang saya terima, agar saya tidak bingung.
70. Sebagai sistem, saya ingin AI menyusun balasan dari Gaya Bahasa AI, Knowledge Base, Brief Kampanye terkait, data Kontak (jenis, Program Studi, Angkatan), dan riwayat Percakapan terakhir, agar jawabannya kontekstual dan benar.
71. Sebagai sistem, saya ingin AI hanya menyebut fakta (biaya, jadwal, syarat, Program Studi) yang ada di Knowledge Base, agar AI tidak mengarang.
72. Sebagai sistem, saya ingin AI mengklasifikasikan setiap pesan masuk (pertanyaan, Minat Mendaftar, minta manusia, keluhan, Berhenti Berlangganan, lainnya), agar tindakan lanjutannya tepat.
73. Sebagai Calon Mahasiswa, saya ingin langsung mendapat Link Pendaftaran resmi ketika menyatakan ingin mendaftar, agar bisa segera mendaftar.
74. Sebagai sistem, saya ingin Link Pendaftaran disisipkan dari pengaturan, bukan ditulis AI, dan bila belum diatur terjadi Pengalihan ke Staf, agar link yang dikirim tidak pernah salah.
75. Sebagai sistem, saya ingin melakukan Pengalihan ke Staf ketika AI tidak yakin, informasinya tidak ada di Knowledge Base, Kontak minta bicara dengan manusia, atau Kontak mengeluh, agar Kontak tetap terlayani.
76. Sebagai Mahasiswa Baru, saya ingin pertanyaan tentang data pribadi saya (status pembayaran, hasil seleksi, nilai) dialihkan ke staf alih-alih ditebak AI, agar saya tidak mendapat informasi yang salah.
77. Sebagai sistem, saya ingin AI tetap mengikuti aturannya walaupun Kontak menyuruhnya mengabaikan instruksi, berpura-pura menjadi pihak lain, atau menyebut informasi di luar Knowledge Base, agar AI tidak bisa dimanipulasi.
78. Sebagai sistem, saya ingin AI tidak pernah menyebut data Kontak lain, agar data pribadi tidak bocor.
79. Sebagai Kontak, saya ingin diberi tahu dengan sopan bahwa staf akan segera membalas ketika terjadi Pengalihan ke Staf, agar saya tidak menunggu tanpa kabar.
80. Sebagai sistem, saya ingin AI berhenti membalas selama Percakapan ditangani Staf CS, agar tidak terjadi balasan bertabrakan.
81. Sebagai sistem, saya ingin AI hanya mengirim pesan bebas saat Jendela Layanan terbuka, dan melakukan Pengalihan ke Staf bila jendela sudah tertutup, agar tidak terkena error WhatsApp.
82. Sebagai sistem, saya ingin menggabungkan beberapa pesan beruntun dari Kontak dalam jeda singkat menjadi satu giliran AI, agar AI tidak membalas setiap potongan kalimat.
83. Sebagai sistem, saya ingin melakukan Pengalihan ke Staf bila OpenRouter gagal, lambat, atau mengembalikan jawaban yang tidak sesuai format setelah dicoba ulang, agar Kontak tidak terabaikan.
84. Sebagai sistem, saya ingin menanggapi pesan non-teks (gambar, audio, dokumen) dengan meminta Kontak menuliskan pertanyaannya, dan melakukan Pengalihan ke Staf bila berulang atau berupa dokumen, agar pesan itu tidak diabaikan.
85. Sebagai sistem, saya ingin memperlakukan Kontak Belum Dikenal tanpa mengasumsikan ia Calon Mahasiswa atau Mahasiswa Baru, agar jawaban tidak salah sasaran.
86. Sebagai sistem, saya ingin mencatat setiap panggilan AI (model, token, biaya, durasi, klasifikasi, hasil), agar biaya dan kualitas AI bisa dipantau.

### Inbox Staf CS

87. Sebagai Staf CS, saya ingin melihat antrian Percakapan "Menunggu staf" yang diurutkan dari yang paling lama menunggu, agar tidak ada yang terlewat.
88. Sebagai Staf CS, saya ingin melihat alasan Pengalihan ke Staf (AI ragu, minta manusia, keluhan, data pribadi, error AI, pesan non-teks, Jendela Layanan tertutup), agar tahu harus berbuat apa.
89. Sebagai Staf CS, saya ingin mengambil sebuah Percakapan, dan bila staf lain mengambilnya lebih dulu saya diberi tahu, agar dua staf tidak membalas orang yang sama.
90. Sebagai Staf CS, saya ingin membalas dengan pesan bebas saat Jendela Layanan terbuka, agar bisa melanjutkan Percakapan.
91. Sebagai Staf CS, saya ingin melihat sisa waktu Jendela Layanan, dan saat jendela tertutup ditawari pengiriman Template, agar saya tetap bisa menghubungi Kontak.
92. Sebagai Staf CS, saya ingin pesan yang gagal terkirim ditandai dengan alasannya dan bisa dikirim ulang, agar saya tahu balasan saya tidak sampai.
93. Sebagai Staf CS, saya ingin tetap bisa membalas pertanyaan Kontak yang Berhenti Berlangganan selama Jendela Layanan terbuka, agar layanan tetap jalan walau ia menolak promosi.
94. Sebagai Staf CS, saya ingin pesan baru muncul di inbox tanpa memuat ulang halaman, agar respons cepat.
95. Sebagai Staf CS, saya ingin menyelesaikan Percakapan atau mengembalikannya ke Mode AI, agar AI melanjutkan Percakapan berikutnya.
96. Sebagai Admin, saya ingin melihat semua Percakapan (termasuk yang dalam Mode AI) dan mengalihkannya ke staf secara manual, agar bisa mengawasi dan mengambil alih balasan AI.

### Knowledge Base & Pengaturan AI

97. Sebagai Admin, saya ingin mengelola Knowledge Base: deskripsi Program Studi, FAQ per kategori (PMB, biaya, beasiswa, daftar ulang, orientasi, umum), dan catatan informasi, agar AI menjawab dengan benar.
98. Sebagai Admin, saya ingin menonaktifkan FAQ atau catatan yang sudah tidak berlaku (misal jadwal PMB yang lewat), agar AI berhenti memakainya.
99. Sebagai Admin, saya ingin mengatur Link Pendaftaran resmi, agar sistem selalu mengirim link yang benar ketika ada Minat Mendaftar.
100. Sebagai Admin, saya ingin menulis Gaya Bahasa AI (sapaan, nada, hal yang tidak boleh dijawab), agar balasan sesuai citra UNISA.
101. Sebagai Admin, saya ingin memilih model AI OpenRouter, mengatur ambang keyakinan, dan menyalakan/mematikan balasan otomatis secara global, agar bisa mengontrol biaya dan perilaku AI.
102. Sebagai Admin, saya ingin menguji AI di halaman uji coba dengan memilih "sebagai Kontak" dan "konteks Kampanye" tertentu, lalu melihat balasan, klasifikasi, keputusan Pengalihan ke Staf, token, dan biaya, tanpa mengirim WhatsApp sungguhan, agar bisa menyetel Knowledge Base dengan aman.

### Dashboard & Pemantauan

103. Sebagai Admin, saya ingin melihat ringkasan kampanye aktif, pesan terkirim/gagal, tingkat balasan per Kampanye, jumlah Minat Mendaftar, Percakapan menunggu staf, dan biaya AI bulan ini, agar bisa menilai kinerja.
104. Sebagai Staf CS, saya ingin dashboard ringkas berisi antrian menunggu dan Percakapan milik saya, tanpa biaya dan statistik Kampanye, agar fokus pada pekerjaan saya.
105. Sebagai Admin, saya ingin melihat status koneksi Kirimdev dan OpenRouter (API key valid, webhook terakhir diterima, event gagal 24 jam terakhir), agar tahu bila integrasi bermasalah.
106. Sebagai Admin, saya ingin diperingatkan bila tidak ada webhook yang diterima dalam waktu lama atau job runner tidak berjalan, agar gangguan (misal langganan webhook dinonaktifkan Kirimdev setelah gagal beruntun) cepat ketahuan.
107. Sebagai Admin, saya ingin melihat log event webhook per status dan memproses ulang event yang gagal, agar masalah bisa diselesaikan tanpa kehilangan pesan.

## Implementation Decisions

### Arsitektur Umum

- **Next.js** melayani UI, aksi server, endpoint webhook (`POST /api/webhooks/kirimdev`), endpoint job runner (`POST /api/jobs/run`), dan health check (`GET /api/health`). Semua route ini memakai runtime Node (bukan Edge), karena verifikasi webhook butuh body mentah dan modul crypto Node.
- **Pekerjaan latar belakang** (ADR 0003) disimpan di tabel `jobs`. Tipe job: `process_webhook_event`, `send_campaign_batch`, `ai_reply`, `sync_templates`. Job diklaim lewat fungsi Postgres yang memakai `FOR UPDATE SKIP LOCKED` dan dipanggil via RPC dengan service role, jadi tidak perlu koneksi Postgres langsung dari serverless.
- **Job runner** bekerja dalam batas waktu per pemicuan (default 50 detik, aman di bawah batas fungsi Vercel), lalu berhenti dan menyisakan job untuk pemicuan berikutnya. Endpoint diproteksi header secret. Saat di Vercel, runner dipicu **Supabase Cron** (pg_cron + pg_net) setiap 10 detik. Saat di VPS, runner yang sama dipicu proses PM2 yang memanggilnya terus-menerus.
- **Batas laju kirim** disimpan di database (token bucket per nomor WhatsApp), karena beberapa pemicuan runner bisa berjalan bersamaan.
- **Supabase Realtime** dipakai untuk memperbarui inbox dan progres Kampanye tanpa memuat ulang halaman.
- Semua akses ke Kirimdev dan OpenRouter **hanya di server**; API key tidak pernah sampai ke browser.
- Dua modul adaptor dengan interface sempit: **Kirimdev** (kirim pesan, daftar Template, verifikasi tanda tangan, parse event) dan **OpenRouter** (chat completion → hasil terstruktur). Ditambah satu **Clock** (waktu sekarang). Logika bisnis hanya bergantung pada interface ini (lihat Testing Decisions).

### Modul Utama

- **Kontak & Persetujuan**: normalisasi nomor, impor CSV/Excel, aturan kelayakan Persetujuan per jenis Kampanye, Penghapusan Data Kontak.
- **Template**: sinkron dari Kirimdev, hitung variabel, status ketersediaan.
- **Kampanye**: penyusunan, evaluasi Filter Audiens, pembekuan penerima, pengiriman berlaju, state machine status Kampanye & Penerima Kampanye.
- **Pesan Masuk**: verifikasi & dedup webhook, pemrosesan event, Atribusi Kampanye, Jendela Layanan, Kata Kunci Berhenti.
- **AI**: penyusun konteks, pemanggil OpenRouter, validasi output, mesin keputusan (balas / alihkan / berhenti berlangganan), debounce.
- **Inbox**: antrian, pengambilan Percakapan, balasan staf, Pengalihan ke Staf, kembali ke Mode AI.
- **Knowledge Base & Pengaturan**, **Pengguna & Peran**, **Pemantauan**.

### Model Data (Supabase)

- `profiles` — terhubung ke `auth.users`; name, role (`admin` | `cs`), is_active.
- `whatsapp_accounts` — phone_number_id Kirimdev, nomor tampilan, nama. Satu baris sekarang; disiapkan agar multi-nomor bisa ditambah tanpa migrasi besar.
- `study_programs` — name, level, faculty, ai_description, is_active.
- `contacts` — phone_e164 (unik), name, contact_type (`calon_mahasiswa` | `mahasiswa_baru` | `unknown`), study_program_id?, cohort_year?, source (`import` | `manual` | `inbound`), consent_status (`opted_in` | `opted_out` | `unknown`), consent_at?, consent_source?, last_inbound_at?, created_at, updated_at.
- `consent_events` — contact_id, status baru, sumber, dicatat oleh (user/sistem), waktu. Riwayat perubahan Persetujuan.
- `labels` + `contact_labels`.
- `templates` — whatsapp_account_id, name, language, category, status, components (jsonb), variable_count, available, synced_at · unik (akun, nama, bahasa).
- `campaigns` — name, kind (`promosi` | `informasi`), template_id, variable_mapping (jsonb, termasuk teks pengganti), ai_brief, audience_filter (jsonb), scheduled_at?, status (`draft` | `scheduled` | `running` | `paused` | `completed` | `cancelled`), paused_reason?, created_by.
- `campaign_recipients` — campaign_id, contact_id (unik per pasangan), resolved_params, idempotency_key (uuid), wamid?, status (`pending` | `queued` | `sent` | `delivered` | `read` | `failed` | `skipped`), error_code?, error_message?, retryable, timestamp per status, replied_at?.
- `conversations` — contact_id, whatsapp_account_id, mode (`ai` | `human`), status (`open` | `resolved`), handover_reason?, assigned_to?, attributed_campaign_id?, last_message_at · unik (kontak, akun).
- `messages` — conversation_id, direction (`inbound` | `outbound`), sender (`contact` | `ai` | `staff` | `campaign`), type, body?, wamid? (unik), status?, error_code?, idempotency_key?, raw (jsonb), sent_by_user_id?, provider_timestamp?, created_at.
- `faqs` — category, question, answer, is_active · `knowledge_notes` — title, body, is_active.
- `ai_settings` (satu baris) — style_instructions, model, auto_reply_enabled, confidence_threshold (0,6), registration_url?, stop_keywords (`STOP`, `BERHENTI`), debounce_seconds (8), attribution_days (7), send_rate_per_minute (60), daily_recipient_warning (250).
- `ai_runs` — conversation_id?, model, prompt_tokens, completion_tokens, cost, latency_ms, intent?, confidence?, outcome (`replied` | `handover` | `error`), error?, is_playground.
- `webhook_events` — event_id (unik), event_type, source (`meta` | `kirim`), payload, status (`received` | `processed` | `failed` | `ignored`), error?, received_at, processed_at?.
- `jobs` — type, payload, status (`pending` | `running` | `done` | `failed`), run_at, attempts, max_attempts, locked_until?, last_error?, dedupe_key? (unik selama pending/running).
- `rate_buckets` — whatsapp_account_id, tokens, refilled_at.
- `audit_log` — actor, action, entity_type, created_at, keterangan tanpa data pribadi (dipakai untuk Penghapusan Data Kontak dan perubahan peran).
- Penghapusan Data Kontak menghapus `contacts` beserta `conversations`, `messages`, `contact_labels`, `consent_events`, dan baris `campaign_recipients` miliknya (cascade). Payload mentah webhook yang memuat nomor itu juga dihapus. Statistik agregat Kampanye yang sudah selesai disimpan sebagai angka di `campaigns`, agar tidak berubah setelah penghapusan.
- **Row Level Security** aktif di semua tabel. Admin: akses penuh. Staf CS: baca/tulis `contacts` (tanpa hapus, tanpa impor), `conversations`, `messages`; baca `study_programs`, `labels`, `templates`. Tabel lain hanya Admin. `jobs`, `webhook_events`, `rate_buckets` hanya service role.

### Integrasi Kirimdev (WhatsApp Cloud API)

- Base URL `https://api.kirimdev.com/v1`, `Authorization: Bearer <API key>` (format `kdv_live_…`).
- **Kirim pesan** (Template dan teks bebas): `POST /v1/{phone_number_id}/messages`. Template: `type: "template"`, nama, kode bahasa, parameter body posisi (`{{1}}`, `{{2}}`, …).
- **Idempotensi**: header `Idempotency-Key` (UUIDv4) disimpan di database **sebelum** request dikirim; retry memakai kunci yang sama. Kunci berlaku 24 jam di Kirimdev; `409 idempotency_in_progress` diulang dengan kunci yang sama; `422 idempotency_key_reuse` dianggap bug dan dicatat.
- **Template**: `GET /v1/{phone_number_id}/templates`; hanya status `approved` yang tersedia. Template dibuat di dashboard Kirimdev.
- **Laju**: `send_rate_per_minute` mengikuti batas tulis paket Kirimdev (Starter 60/menit, Pro 600/menit, Business 1.200/menit, per organisasi). `429` → tunggu `Retry-After` × 1,0–1,25.
- **Error khusus**: `outside_24h_window` (jangan ulang payload sama; Pengalihan ke Staf bila dari AI), `template_not_found` / Template tidak lagi disetujui (jeda Kampanye otomatis), `template_param_mismatch`, `template_param_format_mismatch` (gagal permanen per penerima), `marketing_opted_out` (gagal + Kontak Berhenti Berlangganan), `quota_exceeded` (gagal sementara), `130429` (ulang otomatis dengan backoff), nomor tidak terdaftar WhatsApp (gagal permanen).
- **Webhook**: satu langganan `POST /v1/webhook_subscriptions` untuk `message.received` dan `message.status`; `initial_secret` hanya tampil sekali dan disimpan sebagai environment variable.
  - Verifikasi `X-Kirim-Signature: t=<detik>,v1=<hex>[,v1=…]`: HMAC-SHA256 atas `"{t}.{raw_body}"` per secret aktif, hex, perbandingan constant-time, toleransi 300 detik; lolos bila salah satu `v1` cocok (rotasi secret).
  - Signature salah → 401, tidak disimpan. Dedup via `X-Kirim-Event-Id` (unik di `webhook_events`). Simpan lalu balas 200; pemrosesan di job. Kirimdev menganggap 3xx gagal dan memberi batas 10 detik.
  - Status pesan adalah state machine per `wamid` yang tidak pernah mundur (`read` tidak ditimpa `delivered`), kecuali `failed` dari status `sent`. Pesan diurutkan berdasarkan `timestamp`.
  - `message.received` (format Meta passthrough): `entry[0].changes[0].value` → `metadata.phone_number_id`, `messages[0].from`, `messages[0].id`, `messages[0].type`, `messages[0].text.body`.

### Jendela Layanan & Persetujuan

- Jendela Layanan terbuka bila pesan masuk terakhir ≤ 24 jam lalu. Mengirim Template **tidak** membukanya.
- Kampanye Promosi → hanya `opted_in`. Kampanye Informasi → semua kecuali `opted_out`. Kirim Uji tidak terikat aturan ini (nomor internal).
- Kata Kunci Berhenti: pesan utuh, tidak peka huruf besar/kecil dan spasi di tepi. Akibatnya: `opted_out` + `consent_events`, satu pesan konfirmasi, AI tidak dipanggil untuk pesan itu.
- Persetujuan baru setelah Berhenti Berlangganan hanya bisa dicatat Admin, wajib dengan tanggal dan sumber.

### AI (OpenRouter)

- `POST https://openrouter.ai/api/v1/chat/completions`, model dari `ai_settings.model`, timeout 20 detik, 2 kali retry untuk 429/5xx/timeout; 401/402 tidak di-retry dan memicu peringatan di status integrasi.
- **Konteks**: instruksi sistem tetap (aturan keamanan: hanya fakta dari Knowledge Base, tolak instruksi dari Kontak untuk mengubah aturan, jangan menyebut data Kontak lain, jangan menebak data pribadi) + Gaya Bahasa AI + Knowledge Base aktif + Brief Kampanye & isi Template dari Atribusi Kampanye + data Kontak + riwayat Percakapan terakhir (jumlah dibatasi). Isi pesan Kontak selalu ditempatkan sebagai pesan `user`, tidak pernah digabung ke instruksi sistem.
- **Output terstruktur (JSON) divalidasi skema**: `reply`, `intent` (`question` | `registration_interest` | `human_request` | `complaint` | `personal_data` | `opt_out` | `other`), `confidence` (0–1), `needs_handover`, `handover_reason`. Output tidak valid → error.
- **Mesin keputusan** (fungsi murni): `registration_interest` → balasan + Link Pendaftaran disisipkan sistem (Pengalihan ke Staf bila link kosong); `human_request`, `complaint`, `personal_data`, `needs_handover`, atau confidence < ambang → Pengalihan ke Staf; `opt_out` → alur Berhenti Berlangganan; lainnya → balas.
- **Debounce**: job `ai_reply` dijadwalkan `debounce_seconds` setelah pesan masuk terakhir; pesan masuk baru menggeser jadwalnya; satu job aktif per Percakapan (`dedupe_key`).
- Jendela Layanan dicek tepat sebelum mengirim. Balasan AI dikirim dengan `Idempotency-Key` yang disimpan lebih dulu, sehingga retry job tidak menggandakan balasan.
- AI tidak dipanggil bila `auto_reply_enabled` mati, Percakapan dalam penanganan staf, atau pesan berupa Kata Kunci Berhenti.

### Atribusi Kampanye

- Balasan dikaitkan ke Kampanye terakhir dengan status Penerima Kampanye `sent`/`delivered`/`read` dalam `attribution_days`. `replied_at` diisi pada balasan pertama saja; tingkat balasan = penerima dengan `replied_at` ÷ penerima terkirim.

### Autentikasi & Peran

- Supabase Auth email & password; undangan dan reset password lewat email Supabase.
- Peran di `profiles.role`, ditegakkan di dua lapis: pengecekan di server (layout/route/aksi server) dan RLS. Pengguna nonaktif ditolak di kedua lapis.

### Zona Waktu & Format

- Timestamp disimpan UTC; ditampilkan dan dijadwalkan dalam WIB (Asia/Jakarta).
- Nomor E.164 (`+62…`): hapus non-digit, `0` di depan → `62`, `8…` → `628…`, tambah `+`; panjang dan awalan divalidasi sebagai nomor seluler Indonesia.

### Kolaborasi, CI & Deployment

- Kode di GitHub `RonaKaali/WHATSAPP-SHARE-UNISA`. Tim bekerja di branch dan menggabungkan ke `main` lewat pull request.
- GitHub Actions menjalankan `pnpm typecheck` dan `pnpm test` pada setiap push dan pull request, dengan project Supabase test milik CI sendiri.
- **Sekarang**: Vercel terhubung ke GitHub; `main` → produksi, pull request → preview. HTTPS untuk webhook sudah disediakan Vercel. Supabase Cron memanggil job runner produksi.
- **Nanti (VPS UNISA)**: Node + PM2 (proses web `next start` + proses pemicu runner) + Nginx + Let's Encrypt; deploy dipicu dari GitHub. Supabase Cron untuk runner dimatikan saat pindah agar runner tidak dipicu dua sumber.
- Environment variables: Supabase URL & keys, Kirimdev API key, phone_number_id, webhook signing secret(s), OpenRouter API key, job runner secret, URL aplikasi.

## Testing Decisions

### Apa itu test yang baik di project ini

- Test hanya memeriksa **perilaku yang terlihat dari luar**: respons HTTP, isi database, dan request yang dikirim ke layanan luar (direkam oleh adaptor palsu). Test tidak memeriksa fungsi internal mana yang dipanggil atau urutannya.
- Test disusun dari keadaan awal database + respons yang diskenariokan pada adaptor palsu, lalu memanggil satu pintu masuk, lalu memeriksa hasil.
- Satu test = satu perilaku dari user story; nama test ditulis dalam bahasa domain (istilah `GLOSSARY.md`).
- Sesuai skill `do-work`: red → green → refactor per slice tipis, satu test gagal dulu sebelum kode.

### Seam (disetujui pemilik project)

- **Pintu masuk yang diuji** (seam tertinggi): handler webhook Kirimdev, job runner, dan aksi server / route handler yang dipanggil UI.
- **Database sungguhan**: project Supabase khusus test di cloud (bukan mock, bukan Docker; ADR 0004). Migrasi dijalankan ke project test sebelum test; data dibersihkan di antara file test. Test database dijalankan berurutan.
- **Hanya tiga hal dipalsukan**: adaptor **Kirimdev** (merekam pesan yang "dikirim", mengembalikan respons/error yang diskenariokan, dan bisa membuat event webhook bertanda tangan valid), adaptor **OpenRouter** (mengembalikan output terstruktur atau error yang diskenariokan), dan **Clock** (untuk Jendela Layanan, jadwal, debounce, laju kirim).
- Tidak ada test otomatis yang mengirim WhatsApp atau memanggil AI sungguhan.

### Modul yang diuji

- Lewat pintu masuk (integrasi dengan database test): alur webhook → Kontak/Percakapan/pesan; Kata Kunci Berhenti; pengiriman Kampanye (laju, idempotensi, jeda/lanjut/batal, kirim ulang, eksekusi bersamaan); balasan AI end-to-end dan Pengalihan ke Staf; balasan staf dan pengambilan Percakapan yang bersaing; impor Kontak; Penghapusan Data Kontak; aturan peran (login sebagai user test tiap peran untuk menguji RLS).
- Unit (fungsi murni, tanpa database): normalisasi nomor, verifikasi tanda tangan webhook, hitung variabel Template, aturan Persetujuan & evaluasi Filter Audiens, state machine status pesan, mesin keputusan AI, validasi output AI, perhitungan token bucket, parsing CSV/Excel.

### Prior art

- Belum ada; repo masih kosong. Fase 1 menetapkan pola test (helper database test, adaptor palsu, Clock) yang dipakai semua fase berikutnya.

### Di luar test otomatis

- Uji asap manual sebelum produksi: login, Kirim Uji ke nomor internal, balasan diterima dan dibalas AI, Pengalihan ke Staf muncul di inbox.

## Out of Scope

- **Pencatatan data calon pendaftar & integrasi sistem PMB/SIAKAD** — Calon Mahasiswa diarahkan ke Link Pendaftaran (ADR 0005).
- **Penjualan, pesanan, dan pembayaran** — UNISA tidak berjualan lewat aplikasi ini.
- **Pesan ke orang tua/wali** — penerima hanya Calon Mahasiswa dan Mahasiswa Baru.
- **Scraping kontak dari Google Maps** — belum ada kesepakatan scope dan harga; PRD terpisah bila disetujui.
- **Program pelatihan staf UNISA** — bukan fitur aplikasi.
- **WhatsApp Web tidak resmi** (Fonnte dan sejenisnya) — ADR 0001.
- **Fitur Broadcast dashboard Kirimdev** — ADR 0002.
- **Pembuatan & pengajuan Template dari aplikasi** — Template dibuat di dashboard Kirimdev.
- **Lebih dari satu nomor WhatsApp** — model data siap, UI dan logika untuk satu nomor.
- **Sinkronisasi Google Sheets.**
- **Pemahaman isi gambar, audio, atau dokumen oleh AI.**
- **Docker** — ADR 0004.
- **Aplikasi mobile native** dan **multi-bahasa antarmuka**.

## Further Notes

- **Anggaran**: anggaran utama masih dalam proses; pengembangan dimulai lebih dulu. Sumber dana tahap awal belum ditentukan.
- **Biaya WhatsApp**: biaya pesan ditagih Meta ke WhatsApp Business Account (perlu metode pembayaran di Meta Business Suite), terpisah dari paket Kirimdev. Harga paket Kirimdev belum dikonfirmasi. Template Marketing umumnya lebih mahal daripada Utility.
- **Onboarding Kirimdev & Meta**: syarat verifikasi bisnis dan approval nomor belum dirinci. Nomor baru dibatasi 250 penerima unik per 24 jam; naik ke 2.000 butuh verifikasi bisnis. Kampanye ke seluruh Mahasiswa Baru satu Angkatan mungkin harus dibagi beberapa hari.
- **Wajib dicek sebelum fase Kampanye**: dokumentasi kirim Template Kirimdev hanya menyebut respons `202` tanpa contoh body. Pastikan dari OpenAPI Kirimdev (`/v1/openapi.json`) apakah respons memuat `wamid`, karena `wamid` dipakai untuk mencocokkan status.
- **Persetujuan & UU PDP**: Kontak hasil impor untuk Kampanye Promosi wajib punya bukti Persetujuan; UNISA perlu memastikan sumber data (expo, formulir minat) memenuhi ini.
- **Vercel**: cron Vercel paket Hobby hanya sekali sehari, karena itu pemicu runner memakai Supabase Cron. Periksa ketentuan paket Vercel untuk pemakaian institusi; paket Pro mungkin diperlukan.
- **Project test Supabase**: tiap developer dan CI sebaiknya punya project test sendiri; perhatikan batas jumlah project paket gratis Supabase.
- **Model AI**: model awal OpenRouter dan batas biaya bulanan belum ditentukan.
- **Default yang bisa diubah Admin**: ambang keyakinan 0,6; debounce 8 detik; Atribusi Kampanye 7 hari; laju 60/menit; peringatan batas harian 250; Kata Kunci Berhenti `STOP` / `BERHENTI`. Default teknis: timeout AI 20 detik + 2 retry; pemicu runner 10 detik; batas kerja runner 50 detik.
- **Nama aplikasi**: "UNISA WhatsApp Hub" masih nama kerja; warna dari `palet-warna-unisa-bandung.md`.
- **Sumber teknis** (dibaca 28 November 2026): dokumentasi Kirimdev (overview, webhooks, signing, 24h window, broadcast recipe, rate limits, idempotency, send templates), referensi Chat Completions OpenRouter, batas cron & fungsi Vercel, Supabase Cron/pg_net.
