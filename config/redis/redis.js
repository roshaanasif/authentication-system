
const Redis = require("ioredis");

// Normal application Redis connection
const redis = new Redis(process.env.REDIS_URL, {
  maxRetriesPerRequest: 3,
  retryStrategy(times) {
    return Math.min(times * 100, 2000);
  },
});

// BullMQ Redis connection
const bullRedis = new Redis(process.env.REDIS_URL, {
  maxRetriesPerRequest: null,
  retryStrategy(times) {
    return Math.min(times * 100, 2000);
  },
});

redis.on("connect", () => {
  console.log("Application Redis connected");
});

redis.on("error", (err) => {
  console.error("Application Redis error:", err.message);
});

bullRedis.on("error", (err) => {
  console.error("BullMQ Redis error:", err.message);
});

// const connectRedis = async () => {
//   try {
//     await Promise.all([
//       redis.connect(),
//       bullRedis.connect(),
//     ]);

//     console.log("Redis connections successful");
//   } catch (error) {
//     console.error("Redis connection failed:", error.message);
//     throw error;
//   }
// };

const connectRedis = async () => {
  await Promise.all([
    new Promise((resolve, reject) => {
      if (redis.status === "ready") return resolve();

      redis.once("ready", resolve);
      redis.once("error", reject);
    }),
    new Promise((resolve, reject) => {
      if (bullRedis.status === "ready") return resolve();

      bullRedis.once("ready", resolve);
      bullRedis.once("error", reject);
    }),
  ]);
};

module.exports = {
  redis,
  bullRedis,
  connectRedis,
};
