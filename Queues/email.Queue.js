
const { Queue } = require("bullmq");

const { bullQueueRedis } = require("../config/redis/redis");

const emailQueue = new Queue("email-queue", {
  connection: bullQueueRedis,
});

module.exports = emailQueue;