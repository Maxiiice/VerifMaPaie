/** PM2 : application + tâches planifiées (voir DEPLOY.md). */
module.exports = {
  apps: [
    {
      name: "verifmapaie",
      script: "node_modules/next/dist/bin/next",
      args: "start -p 3000",
      instances: 1,
      exec_mode: "fork",
      env: { NODE_ENV: "production" },
      max_memory_restart: "1G",
    },
    {
      name: "verifmapaie-reminders",
      script: "node_modules/tsx/dist/cli.mjs",
      args: "scripts/send-reminders.ts",
      cron_restart: "*/15 * * * *",
      autorestart: false,
      env: { NODE_ENV: "production" },
    },
    {
      name: "verifmapaie-maintenance",
      script: "node_modules/tsx/dist/cli.mjs",
      args: "scripts/maintenance.ts",
      cron_restart: "5 * * * *",
      autorestart: false,
      env: { NODE_ENV: "production" },
    },
  ],
};
