
const { Worker } = require("bullmq");

const { bullWorkerRedis, redis } = require("../config/redis/redis");

const {
  generateEmailHtml,
  generateWelcomeEmailHtml,
} = require("../utils/utils");

const sendEmail = require("../services/email.service");

const emailWorker = new Worker(
  "email-queue",

  async (job) => {
    console.log(`Processing email job: ${job.id}`);

    if (job.name === "send-otp") {
      const { email, otp, generationId } = job.data;

      const otpRecord = await redis.get(`otp:${email}`);

      if (!otpRecord) {
        return { skipped: true, reason: "OTP expired" };
      }

      const parsedOtp = JSON.parse(otpRecord);

      if (parsedOtp.generationId !== generationId) {
        return { skipped: true, reason: "Old OTP" };
      }

      const ttl = await redis.pttl(`otp:${email}`);

      if (ttl <= 0) {
        return { skipped: true, reason: "OTP expired" };
      }

      const emailHtml = generateEmailHtml(otp);

      await sendEmail(
        email,
        "Your OTP verification",
        `Your OTP code is ${otp}`,
        emailHtml
      );

      return { success: true, email };
    }

    if (job.name === "welcome-Email") {
      const { email, username } = job.data;

      await sendEmail(
        email,
        "Welcome Aboard!",
        `Welcome ${username}! Your account is ready.`,
        generateWelcomeEmailHtml(username)
      );

      return { success: true, email };
    }
  },

  {
    connection: bullWorkerRedis,
    concurrency: 5,
  }
);

emailWorker.on("completed", (job) => {
  console.log(`Job ${job.id} completed`);
});

emailWorker.on("failed", (job, error) => {
  console.error(`Job ${job?.id} failed:`, error.message);
});

module.exports = emailWorker;
