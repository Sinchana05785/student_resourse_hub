const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

const { connectDB, disconnectDB } = require('./config/db');
const { ensureSeedData } = require('./seed/seedData');
const { createApp } = require('./app');

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  const dbInfo = await connectDB();
  console.log(`MongoDB connected (${dbInfo.mode})`);

  await ensureSeedData();

  const app = createApp();
  const server = app.listen(PORT, () => {
    console.log(`Study Resource Sharing Hub API running on http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
