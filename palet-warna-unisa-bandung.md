# Palet Warna Website UNISA Bandung
> Sumber: [https://www.unisa-bandung.ac.id/](https://www.unisa-bandung.ac.id/)

---

## 1. Warna Utama (Primary Brand Colors)
Warna hijau identitas khas Universitas 'Aisyiyah Bandung:

| No | Peran / Nama Warna | Kode Hex | Nilai RGB | Penggunaan |
|:---|:---|:---:|:---:|:---|
| 1 | **Primary Green** | `#008F5A` | `rgb(0, 143, 90)` | Warna utama brand, navbar, tombol CTA primer, badge utama |
| 2 | **Primary Dark** | `#005F3D` | `rgb(0, 95, 61)` | State hover tombol, header section, aksen pembatas |
| 3 | **Deep Forest Green** | `#173B2E` | `rgb(23, 59, 46)` | Background footer, section bertema gelap (*high contrast*) |

---

## 2. Warna Aksen & Sorotan (Accent & Highlight Colors)
Digunakan untuk menarik perhatian, label promosi, dan status/ikon:

| No | Peran / Nama Warna | Kode Hex | Nilai RGB | Penggunaan |
|:---|:---|:---:|:---:|:---|
| 1 | **Lime Yellow** | `#D7E83F` | `rgb(215, 232, 63)` | Aksen cerah, penanda teks penting, badge headline |
| 2 | **Warm Gold / Ochre** | `#D6B342` | `rgb(214, 179, 66)` | Aksen sekunder, ikon kontak, penanda prestasi |

---

## 3. Warna Permukaan & Tint (Surface & Background Tints)
Memberikan nuansa lembut dan ramah membaca (*eye-friendly*):

| No | Peran / Nama Warna | Kode Hex | Nilai RGB | Penggunaan |
|:---|:---|:---:|:---:|:---|
| 1 | **Soft Mint Cream** | `#F3FBF7` | `rgb(243, 251, 247)` | Latar belakang section selang-seling (*alternate sections*) |
| 2 | **Mint Tint** | `#EAF7F0` | `rgb(234, 247, 240)` | Wadah ikon bulat (*icon badges*), hover card lembut |
| 3 | **Border Soft Green** | `#D3E9DD` | `rgb(211, 233, 221)` | Garis batas card tematik hijau lembut |

---

## 4. Tipografi & Warna Netral (Text & Neutrals)
Standar keterbacaan teks dan struktur antarmuka:

| No | Peran / Nama Warna | Kode Hex | Nilai RGB | Penggunaan |
|:---|:---|:---:|:---:|:---|
| 1 | **Text Primary (Slate)** | `#27343D` | `rgb(39, 52, 61)` | Teks isi utama (body copy), judul section |
| 2 | **Text Muted** | `#6E7A82` | `rgb(110, 122, 130)` | Teks sekunder, metadata tanggal, label kategori |
| 3 | **Border Light Neutral** | `#E8ECEF` | `rgb(232, 236, 239)` | Garis batas komponen umum, pembatas baris |
| 4 | **White Pure** | `#FFFFFF` | `rgb(255, 255, 255)` | Latar kartu (*cards*), kontainer konten putih |

---

## 5. Implementasi CSS / Tailwind

### CSS Custom Properties
```css
:root {
  /* Brand Green */
  --unisa-primary: #008F5A;
  --unisa-primary-dark: #005F3D;
  --unisa-primary-deep: #173B2E;

  /* Accent */
  --unisa-accent-lime: #D7E83F;
  --unisa-accent-gold: #D6B342;

  /* Surface & Tint */
  --unisa-bg-cream: #F3FBF7;
  --unisa-bg-mint: #EAF7F0;
  --unisa-border-mint: #D3E9DD;

  /* Neutral & Text */
  --unisa-text: #27343D;
  --unisa-text-muted: #6E7A82;
  --unisa-border: #E8ECEF;
  --unisa-white: #FFFFFF;
}
```

### Konfigurasi Tailwind CSS (`tailwind.config.js`)
```javascript
module.exports = {
  theme: {
    extend: {
      colors: {
        unisa: {
          green: {
            DEFAULT: '#008F5A',
            dark: '#005F3D',
            deep: '#173B2E',
            mint: '#EAF7F0',
            cream: '#F3FBF7',
            border: '#D3E9DD',
          },
          lime: '#D7E83F',
          gold: '#D6B342',
          slate: '#27343D',
          muted: '#6E7A82',
        }
      }
    }
  }
}
```
