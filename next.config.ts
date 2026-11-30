import type { NextConfig } from "next";

// cacheComponents & partialPrefetching sengaja tidak diaktifkan: semua halaman aplikasi ini
// berada di balik login dan selalu dinamis, jadi model rendering dinamis klasik lebih sederhana.
const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // Impor Kontak mengirim isi file (maks. 5000 baris) sebagai data. Batas body Vercel 4,5 MB.
      bodySizeLimit: "4mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
