import { Pool } from 'pg';
import Redis from 'ioredis';
import dotenv from 'dotenv';

dotenv.config();

const PG_URL = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/links_db';
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

export const pgPool = new Pool({
  connectionString: PG_URL,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

// Used for BullMQ (ioredis connection)
export const redisConnection = new Redis(REDIS_URL, {
  maxRetriesPerRequest: null,
});

// Validate DB connection on start
export async function testDbConnection() {
  try {
    const client = await pgPool.connect();
    console.log('✅ Connected to PostgreSQL');
    client.release();
  } catch (error) {
    console.error('❌ Error connecting to PostgreSQL:', error);
  }
}
