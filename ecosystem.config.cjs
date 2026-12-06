// PM2 process file. Start with:  pm2 start ecosystem.config.cjs
// Settings (database, Paystack, SMTP…) are read from backend/.env by the app itself, not from here.
module.exports = {
  apps: [
    {
      name: 'drinkware-api',
      cwd: __dirname + '/backend',
      script: 'dist/server.js',
      // One process: the unpaid-order expiry sweep runs inside it.
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_restarts: 20,
      restart_delay: 5000,
      max_memory_restart: '600M',
      // Windows cannot deliver SIGINT to the process; PM2 sends a 'shutdown' message instead.
      shutdown_with_message: true,
      kill_timeout: 12000,
      time: true,
      env: { NODE_ENV: 'production' },
    },
  ],
};
