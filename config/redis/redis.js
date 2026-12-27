const Redis = require("ioredis");

// Application Redis
const redis = new Redis(process.env.REDIS_URL, {
  maxRetriesPerRequest: 3,
  lazyConnect: true,

  retryStrategy(times) {
    return Math.min(times * 100, 2000);
  },
});

// BullMQ Redis
const bullQueueRedis = new Redis(process.env.REDIS_URL, {
  maxRetriesPerRequest: null,
  lazyConnect: true,

  retryStrategy(times) {
    return Math.min(times * 100, 2000);
  },
});

const bullWorkerRedis = new Redis(process.env.REDIS_URL, {
  maxRetriesPerRequest: null,
  lazyConnect: true,

  retryStrategy(times) {
    return Math.min(times * 100, 2000);
  },
});

// Application Redis events
redis.on("connect", () => {
  console.log("Application Redis connected");
});

redis.on("ready", () => {
  console.log("Application Redis ready");
});

redis.on("error", (err) => {
  console.error("Application Redis error:", err.message);
});

// BullMQ Redis events
bullQueueRedis.on("connect", () => {
  console.log("BullMQ Queue Redis connected");
});

bullQueueRedis.on("ready", () => {
  console.log("BullMQ Queue Redis ready");
});

bullQueueRedis.on("error", (err) => {
  console.error("BullMQ Queue Redis error:", err.message);
});

bullWorkerRedis.on("connect", () => {
  console.log("BullMQ Worker Redis connected");
});

bullWorkerRedis.on("ready", () => {
  console.log("BullMQ Worker Redis ready");
});

bullWorkerRedis.on("error", (err) => {
  console.error("BullMQ Worker Redis error:", err.message);
});

// Connect application Redis only
const connectRedis = async () => {
  try {
    if (redis.status === "wait") {
      await redis.connect();
    } else if (redis.status !== "ready") {
      await new Promise((resolve, reject) => {
        redis.once("ready", resolve);
        redis.once("end", () => reject(
          new Error("Application Redis connection ended")
        ));
      });
    }

    await redis.ping();

    console.log("Application Redis is ready");
  } catch (error) {
    console.error("Redis connection failed:", error.message);
    throw error;
  }
};

module.exports = {
  redis,
  bullQueueRedis,
  bullWorkerRedis,
  connectRedis,
};