import mongoose from 'mongoose';
import dotenv from 'dotenv';
import app from './app.js';

dotenv.config();

const PORT = process.env.PORT || 5000;

let mongoServer;

const startServer = async () => {
  try {
    let mongoUri = process.env.MONGODB_URI;

    if (!mongoUri) {
      console.log('No MONGODB_URI found in env. Initializing In-Memory MongoDB Server for local testing...');
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      mongoServer = await MongoMemoryServer.create();
      mongoUri = mongoServer.getUri();
      console.log(`In-Memory MongoDB initialized successfully at: ${mongoUri}`);
    }

    await mongoose.connect(mongoUri);
    console.log('MongoDB database connected successfully!');

    app.listen(PORT, () => {
      console.log(`DeskFlow server running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start DeskFlow server:', error);
    process.exit(1);
  }
};

startServer();

// Handle graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM signal received: closing HTTP server');
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
  process.exit(0);
});
