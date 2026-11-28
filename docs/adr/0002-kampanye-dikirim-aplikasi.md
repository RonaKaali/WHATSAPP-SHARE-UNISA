# Kampanye dikirim aplikasi per penerima, bukan lewat fitur Broadcast Kirimdev

Kirimdev punya menu Broadcast di dashboard-nya, tetapi API-nya hanya bisa membaca hasil broadcast dan tidak bisa membuatnya. Karena itu aplikasi mengirim Template ke setiap Penerima Kampanye sendiri lewat endpoint kirim pesan. Dengan cara ini Filter Audiens memakai data Kontak di aplikasi (jenis, Program Studi, Angkatan, Persetujuan), dan setiap balasan bisa dikaitkan ke Kampanye yang tepat untuk konteks AI.

## Consequences

- Aplikasi wajib mengatur sendiri laju kirim (batas tulis paket Kirimdev per organisasi), idempotensi per penerima, jeda/lanjut/batal, dan kirim ulang.
- Jangan menggabungkan dengan fitur Broadcast dashboard Kirimdev untuk audiens yang sama, karena status dan atribusinya tidak tercatat di aplikasi.
