
const Redis=require("ioredis");


const redis = new Redis(process.env.REDIS_URL , {
  maxRetriesPerRequest: 3,
  retryStrategy(times) {
    const delay = Math.min(times * 100, 2000);
    return delay;
  },
});

redis.on("connect", () => {
  console.log("Redis connected successfully");
});

redis.on("ready", () => {
  console.log("Redis is ready to use");
});

redis.on("error", (err) => {
  console.error("Redis connection error:", err.message);
});

redis.on("close", () => {
  console.log("Redis connection closed");
});

const connectRedis = async () => {
  try {
    await redis.connect();
    console.log("[Redis] Connection successful");
  } catch (error) {
    console.error("[Redis] Failed to connect:", error.message);
  }
};

module.exports={redis, connectRedis};
