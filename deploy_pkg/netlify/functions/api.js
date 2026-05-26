import serverless from 'serverless-http';
import mongoose from 'mongoose';
import app from '../../backend/app.js';

let isConnected = false;

const connectDb = async () => {
  if (isConnected) {
    return;
  }

  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error('MONGODB_URI environment variable is required in production.');
  }

  await mongoose.connect(mongoUri);
  isConnected = true;
  console.log('MongoDB serverless connected successfully');
};

const serverlessHandler = serverless(app);

export const handler = async (event, context) => {
  // Make sure to disable context waiting for empty event loop
  context.callbackWaitsForEmptyEventLoop = false;

  try {
    await connectDb();
  } catch (err) {
    console.error('Serverless connection error:', err);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: 'Database connection failed' }),
    };
  }

  return await serverlessHandler(event, context);
};
