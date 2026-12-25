const express = require("express");
// const router = express.Router();

const authRouter=express.Router();
const authControllers=require('../controllers/auth.controllers')
const rateLimitter =require("../middleware/otpRateLimiter")
const { validate } = require("../middleware/validate.middleware");
const {
    registerSchema,
    loginSchema,
    verifyEmailSchema,
    resendOTPSchema
} = require("../validation/auth-validation");

authRouter.post('/login', validate(loginSchema), authControllers.login);

authRouter.post('/register', validate(registerSchema), authControllers.register);

authRouter.get('/get-me', authControllers.getMe);

authRouter.get('/refresh-token',authControllers.refreshToken);

authRouter.get('/logout',authControllers.logOut);

authRouter.get('/logout-all',authControllers.logOutAll);

authRouter.get('/verify-email',validate(verifyEmailSchema),rateLimitter, authControllers.verifyEmail);

authRouter.get('/resend-otp',validate(resendOTPSchema), authControllers.resendOTP);

module.exports=authRouter

