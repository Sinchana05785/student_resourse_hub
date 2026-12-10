const mongoose = require('mongoose');

let memoryServer = null;

/**
 * Connect to MongoDB using MONGO_URI, falling back to an in-memory MongoDB
 * instance in local/dev environments if configured and no daemon is reachable.
 */
async function connectDB(uriOverride) {
  const targetUri = uriOverride || process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/study_resource_hub';
  const allowFallback = process.env.ALLOW_MEMORY_DB_FALLBACK !== 'false';

  try {
    await mongoose.connect(targetUri, {
      serverSelectionTimeoutMS: 2500,
    });
    return { mode: 'external', uri: targetUri };
  } catch (err) {
    if (!allowFallback) {
      throw err;
    }

    const { MongoMemoryServer } = require('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    const memUri = memoryServer.getUri();
    await mongoose.connect(memUri);
    return { mode: 'memory', uri: memUri };
  }
}

async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

module.exports = { connectDB, disconnectDB };
