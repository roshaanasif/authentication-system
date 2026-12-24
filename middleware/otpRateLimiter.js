
const { redis } = require("../config/redis/redis");



const otpRateLimiter = async (req, res, next) => {
    try {
        const { email } = req.body;

        const attemptsKey = `otp_attempts:${email}`;

        const MAX_ATTEMPTS = 5;

        const attempts = Number(
            await redis.get(attemptsKey) || 0
        );

        if (attempts >= MAX_ATTEMPTS) {
            return res.status(429).json({
                message: "Too many OTP attempts. Request a new OTP."
            });
        }

        req.otpAttemptsKey = attemptsKey;

        next();

    } catch (error) {
        next(error);
    }
};

module.exports = otpRateLimiter;
