// PM2 untuk VPS UNISA: `pnpm build` lalu `pm2 start ecosystem.config.cjs`. Panduan: docs/deploy-vps.md
// Environment variable dibaca dari file .env.production di folder ini (tidak masuk Git).
module.exports = {
  apps: [
    {
      name: "unisa-web",
      script: "node_modules/next/dist/bin/next",
      args: "start -p 3000 -H 127.0.0.1",
      env: { NODE_ENV: "production" },
      node_args: "--env-file=.env.production",
      max_memory_restart: "700M",
      time: true,
    },
    {
      name: "unisa-runner",
      script: "scripts/runner-loop.mjs",
      node_args: "--env-file=.env.production",
      restart_delay: 5000,
      time: true,
    },
  ],
};
