module.exports = {
  apps: [
    {
      name: 'yourbili-web',
      script: 'npm',
      args: 'run dev',
      env: {
        NODE_ENV: 'development',
      },
    },
    {
      name: 'yourbili-monitor',
      script: 'npm',
      args: 'run monitor',
      env: {
        NODE_ENV: 'development',
      },
      // 监控模式：如果脚本崩溃会自动重启
      autorestart: true,
      watch: false,
      max_memory_restart: '200M',
    },
  ],
};
