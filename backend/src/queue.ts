import { Queue, QueueEvents } from 'bullmq';
import { redisConnection } from './db';

export const CRAWL_QUEUE_NAME = 'link-crawl-queue';

export interface CrawlJobPayload {
  url: string;
  batch_id: string;
  priority: 'high' | 'normal' | 'low';
  submitted_at: string;
}

export const crawlQueue = new Queue<CrawlJobPayload>(CRAWL_QUEUE_NAME, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 60000, // 1 min -> 2 min -> 4 min
    },
    removeOnComplete: 1000,
    removeOnFail: 5000,
  },
});

export const crawlQueueEvents = new QueueEvents(CRAWL_QUEUE_NAME, {
  connection: redisConnection,
});
