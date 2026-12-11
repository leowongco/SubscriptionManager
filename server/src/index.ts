import { db } from './db'; // 確保啟動時先初始化資料庫 schema
import { createApp } from './app';
import { startCron } from './cron';
import { startTelegramBotPolling, stopTelegramBotPolling } from './lib/telegramBot';

const PORT = parseInt(process.env.PORT || '3000', 10);

const app = createApp();

const server = app.listen(PORT, () => {
  console.log(`SubscriptionManager server listening on port ${PORT}`);
  startCron();
  // 長輪詢跑在背景，不 await——啟動失敗（例如網路不通）不該讓整個 server 掛掉。
  startTelegramBotPolling().catch((error) => {
    console.error('[telegram-bot] 啟動失敗', error);
  });
});

let shuttingDown = false;
function gracefulShutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`收到 ${signal}，正在優雅關閉伺服器...`);
  stopTelegramBotPolling();

  const forceExitTimer = setTimeout(() => {
    try {
      db.close();
    } catch {
      // ignore close error on forced exit
    }
    process.exit(1);
  }, 5000);
  forceExitTimer.unref();

  server.close(() => {
    clearTimeout(forceExitTimer);
    try {
      db.close();
    } catch (error) {
      console.error('關閉資料庫失敗', error);
    }
    process.exit(0);
  });
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
