# WhatsApp resmi lewat BSP Kirimdev, bukan WhatsApp Web tidak resmi

UNISA mengirim dan menerima pesan WhatsApp lewat WhatsApp Business Platform resmi melalui Business Service Provider Kirimdev. Platform WhatsApp Web tidak resmi (misal Fonnte) lebih murah dan tanpa approval Meta, tetapi dinilai kurang aman, tidak stabil, dan berisiko memblokir nomor institusi. Kirimdev dipilih di antara BSP lain karena biayanya terjangkau, dukungan developernya lokal (Indonesia), dan fitur API serta webhook-nya cukup untuk kebutuhan ini.

## Consequences

- Setiap pesan pembuka di luar Jendela Layanan wajib memakai Template yang disetujui Meta; review bisa memakan waktu hingga 48 jam.
- Biaya pesan ditagih Meta ke WhatsApp Business Account UNISA, terpisah dari biaya paket Kirimdev.
- Nomor baru dibatasi 250 penerima unik per 24 jam sampai verifikasi bisnis.
