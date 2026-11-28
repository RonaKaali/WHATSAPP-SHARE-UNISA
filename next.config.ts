import type { NextConfig } from "next";

// cacheComponents & partialPrefetching sengaja tidak diaktifkan: semua halaman aplikasi ini
// berada di balik login dan selalu dinamis, jadi model rendering dinamis klasik lebih sederhana.
const nextConfig: NextConfig = {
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
