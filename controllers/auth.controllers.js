
const usermodel=require('../models/users')
const crypto=require("crypto")
const jwt=require("jsonwebtoken")
const config=require('../config/config')
//without redis
// const sessionModel = require('../models/session.model')
// const otpModel = require('../models/otp.model')

// const sendEmail = require('../services/email.service')
const {generateOtp,generateEmailHtml ,incrementOtpAttempts,resetOtpAttempts} = require('../utils/utils')
const {redis}=require("../config/redis/redis")

const emailQueue =require("../Queues/email.Queue")

exports.login = async(req,res) => {

    try{

         const{email,password}=req.body;

    const user=await usermodel.findOne({email});

    if (!user){
        return res.status(401).json({
            message:"invalid email or password"
        })
    }

    if (!user.verified){
        return res.status(401).json({
            message:"Email not verified ,please verify first "
        })
    }


    const hashPassword=crypto.createHash('sha256').update(password).digest('hex');

    const isValidPassword=hashPassword===user.password;

    if(!isValidPassword){
         return res.status(401).json({
            message:"invalid email or password"
        })
    }

    const sessionId = crypto.randomUUID();

const refreshToken=jwt.sign({
       userid : user._id,
       sId:sessionId
    },
    config.JWT_SECRET,
    {
        expiresIn:"7d"
    }

)

const refreshTokenHash=crypto.createHash("sha256").update(refreshToken).digest("hex")

// without redis
// const session=await sessionModel.create({
//     user: user._id,
//     refreshTokenHash,
//     IP:req.ip,
//     userAgent:req.headers["user-agent"]
// }
// )

// with redis
const multi = redis.multi();

multi.set(`session:${user._id}:${sessionId}`,  
    JSON.stringify({
    user: user._id,
    refreshTokenHash,
    IP: req.ip,
    userAgent: req.headers["user-agent"],
  }),
  {
    EX: 7 * 24 * 60 * 60,
  }
)

multi.sadd(
  `user_sessions:${user._id}`,
  sessionId
);

multi.expire(
  `user_sessions:${user._id}`,
  7 * 24 * 60 * 60
);

await multi.exec();


const accessToken=jwt.sign(
    {
        userid : user._id,
        sId:sessionId
    },
    config.JWT_SECRET,
    {
        expiresIn:"15m"
    } 
)


res.cookie("refreshToken",refreshToken,
    {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/"
    }
)



res.status(200).json({
    message:"user login successfully",
    user:{
        username:user.username,
        email:user.email,
    },
    accessToken
})


    } catch (error) {
        console.error(error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
   


}

exports.register = async(req,res) => {

 try{

       const {username,email,password}=req.body;
        const IsAlreadyRegistered=await usermodel.findOne({
            $or:[
                {email},
                {username}
            ]
        })

        if(IsAlreadyRegistered){
            return res.status(409).json({
                message:"username or email must be unique"
            })
        }
        const hashedPassword=crypto.createHash('sha256').update(password).digest("hex")


        const user=await usermodel.create({
            username,
            email,
            password:hashedPassword
        })

        const otp=generateOtp();
        const generationId = crypto.randomUUID();

        // const emailHtml=generateEmailHtml(otp);


        const otpHash=crypto.createHash('sha256').update(otp).digest("hex");

        // with redis
        await redis.set(`otp:${email}`, 
            JSON.stringify({
            otpHash,
            generationId,
        }) , "EX",
  300)

        //weithout redis
        // const otpmodel=await otpModel.create({
        //     email,
        //     user:user._id,
        //     otpHash,
        // })

        // await sendEmail(email,"your OTP verifictaion" ,`your otp code is ${otp}`,emailHtml)


    
    try{

    await emailQueue.add(
      "send-otp",
      {
        email,
        otp,
         generationId
      },
      {
        attempts: 3,
    
        backoff: {
          type: "exponential",
          delay: 1000,
        },
    
        removeOnComplete: true,
    
        removeOnFail: {
          age: 3600,
          count: 1000,
        },
      }
    );
    
}catch(error){
    console.log("error in adding job to email queue",error)

   const currentOtp = await redis.get(`otp:${email}`);

    if (currentOtp) {
        const parsedOtp = JSON.parse(currentOtp);

        if (parsedOtp.generationId === generationId) {
        await redis.del(`otp:${email}`);
        }
    }

    throw error;
}



        res.status(201).json({
            message:"user register successfully",
            user:{
                username:user.username,
                email:user.email,
                verified:user.verified,
            },

        })

    }catch (error) {

        if (error.code === 11000) {
            return res.status(409).json({
                message: "Username or email already exists",
            });
        }

        console.error("Registration error:", error);

        return res.status(500).json({
            message: "Internal server error"
        });
    }



}

exports.getMe=async(req,res)=>{

    const token =req.headers.authorization?.split(" ")[1];

    if(!token){
        return res.status(401).json({
            message:"token not found"
        })
    }

    const decoded=jwt.verify(token,config.JWT_SECRET);

    const session = await redis.get(
    `session:${decoded.userid}:${decoded.sId}`
    );

    if (!session) {
        return res.status(401).json({
            message: "Session expired or revoked"
        });
    }

    const user=await usermodel.findById(decoded.userid);

    if (!user) {
    return res.status(404).json({
        message: "User not found"
    });
}



    return res.status(200).json({
        message:"user fetched successfully",
        user:{
            username:user.username,
            email:user.email
            }
        })
}

exports.logOut=async(req,res)=>{

    const refreshToken =req.cookies.refreshToken

    if(!refreshToken){
       return res.status(400).json({
            message:"refresh Token not found"
        })
    }

    // without redis
    // const refreshTokenHash=crypto.createHash("sha256").update(refreshToken).digest("hex")

    // const session=await sessionModel.findOne({
    //     refreshTokenHash,
    //     revoke:false
    // })


    // with redis
    const decoded=jwt.verify(refreshToken,config.JWT_SECRET);

    const user=await usermodel.findById(decoded.userid);

    if(!user){
        return res.status(401).json({
            message:"unauthorized access , user not found"
        })
    }


    const session=await redis.get(`session:${user?._id}:${decoded.sId}`)


    if(!session){
         return res.status(401).json({
            message:"invalid token , session not found"
        })
    }

    const sessiondata = JSON.parse(session);

    // Hash received refresh token
    const refreshTokenHash = crypto
      .createHash("sha256")
      .update(refreshToken)
      .digest("hex");

    // Verify refresh token against stored hash
    if (sessiondata.refreshTokenHash !== refreshTokenHash) {
      return res.status(401).json({
        message: "Invalid refresh token",
      });
    }

    const multi = redis.multi();
     multi.del(`session:${user?._id}:${decoded.sId}`)
     multi.sRem(
    `user_sessions:${user?._id}`,
    decoded.sId
    );
    await multi.exec();

    res.clearCookie("refreshToken", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        path: "/"
    });

    res.status(200).json({
        message:"logout successfully"
    })

   

}

exports.logOutAll=async(req,res)=>{
    
    const refreshToken=req.cookies.refreshToken

     if(!refreshToken){
       return res.status(400).json({
            message:"refresh Token not found"
        })
    }

    // without redis
    //  const refreshTokenHash=crypto.createHash("sha256").update(refreshToken).digest("hex")

    // const session=await sessionModel.updateMany({
    //     refreshTokenHash,
    //     revoke:false
    // }, {
    //     revoke:true
    // })

    // with redis
    const decoded=jwt.verify(refreshToken,config.JWT_SECRET);

    const user=await usermodel.findById(decoded.userid);

     if(!user){
        return res.status(401).json({
            message:"unauthorized access , user not found"
        })
    }

    const currentSession=await redis.get(`session:${user?._id}:${decoded?.sId}`)

    if(!currentSession){
        return res.status(401).json({
            message:"invalid token , session not found"
        })
    }

    const sessiondata = JSON.parse(currentSession);

    const refreshTokenHash=crypto.createHash("sha256").update(refreshToken).digest("hex")


    if (sessiondata.refreshTokenHash !== refreshTokenHash) {
      return res.status(401).json({
        message: "Invalid refresh token",
      });
    }

    const sessionIds = await redis.sMembers(
        `user_sessions:${user?._id}`
        );

        
    // if(sessionIds.length === 0){
    //         return res.status(401).json({
    //             message:"invalid , user sessions not found"
    //         })
    //     }


    const multi = redis.multi();    
    if (sessionIds.length > 0) {
      const sessionKeys = sessionIds.map(
        (sId) => `session:${user?._id}:${sId}`
      );

      multi.del(sessionKeys);
    }
   
    
     multi.del(`user_sessions:${user?._id}`);
     
     await multi.exec();

    res.clearCookie("refreshToken", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        path: "/"
    });

    res.status(200).json({
        message:"logout all successfully"
    })
}

exports.refreshToken=async(req,res)=>{

    const refreshToken=req.cookies.refreshToken;

    if(!refreshToken){
        return res.status(400).json({
            message:"refreshToken is required"
        })
    }


    const decoded=jwt.verify(refreshToken,config.JWT_SECRET);

    const user=await usermodel.findById(decoded.userid);

    if(!user){
        return res.status(401).json({
            message:"unauthorized access , user not found"
        })
    }
    //without redis
    // const refreshTokenHash=crypto.createHash("sha256").update(refreshToken).digest("hex")

    // const session=await sessionModel.findOne({
    //     refreshTokenHash,
    //     revoke:false
    // })

    // if(!session){
    //      return res.status(401).json({
    //         message:"invalid refresh token not found"
    //     })
    // }

    //with Redis
     

    const currentSession=await redis.get(`session:${user?._id}:${decoded?.sId}`)

    if(!currentSession){
        return res.status(401).json({
            message:"invalid token , session not found"
        })
    }

    const sessiondata = JSON.parse(currentSession);

    const refreshTokenHash=crypto.createHash("sha256").update(refreshToken).digest("hex")


    if (sessiondata.refreshTokenHash !== refreshTokenHash) {
      return res.status(401).json({
        message: "Invalid refresh token",
      });
    }   
      

    const newAccessToken=jwt.sign(
        {
            userid : user._id,
            sId: decoded.sId,
        },
        config.JWT_SECRET,
        {
            expiresIn:"15m"
        } 
    )

    const newRefreshToken=jwt.sign(
        {
            userid : user._id,
            sId: decoded.sId,
        },
        config.JWT_SECRET,
        {
            expiresIn:"7d"
        } 
    )

    
    
    //   session.refreshTokenHash=newRefreshTokenHash
    
    //   await session.save()
    
    const newRefreshTokenHash = crypto
     .createHash("sha256")
     .update(newRefreshToken)
     .digest("hex");    


    await redis.set(`session:${user._id}:${decoded.sId}`,  
        JSON.stringify({
        user: user._id,
        refreshTokenHash:newRefreshTokenHash,
        IP: req.ip,
        userAgent: req.headers["user-agent"],
    })
    , "EX",
  7 * 24 * 60 * 60
    // {
    //     EX: 7 * 24 * 60 * 60,
    // }
)

    res.cookie("refreshToken",newRefreshToken
        ,{
        httponly:true,
        secure:false,
        sameSite:true,
        expiresIn:7*24*60*60*1000
        }
    )

    res.status(200).json({
        message:"Token generated successfully",
        newAccessToken
    })
}

exports.verifyEmail=async(req,res)=>{
    const {otp,email}=req.body

    //without redis
    // const otpRecord = await otpModel.findOne({
    // email,
    // });

    //with redis
    const otpRecord= await redis.get(`otp:${email}`)
    
    if (!otpRecord) {
    return res.status(400).json({
        message: "OTP expired",
    });
    }

    const parsedOtp = JSON.parse(otpRecord);


    const otpHash=crypto.createHash('sha256').update(otp).digest('hex');

    if(otpHash !== parsedOtp.otpHash ){
         const newAttempts = await incrementOtpAttempts(req.otpAttemptsKey);
         const MAX_ATTEMPTS=5;
          if (newAttempts === 1) {
                await redis.expire(req.otpAttemptsKey, 300);
            }

            if (newAttempts >= MAX_ATTEMPTS) {
                await redis.del(`otp:${email}`);
                await resetOtpAttempts(req.otpAttemptsKey);

                return res.status(429).json({
                    message: "Maximum OTP attempts exceeded. Request a new OTP."
                });
            }

            return res.status(401).json({
                message: "Invalid OTP",
                remainingAttempts: MAX_ATTEMPTS - newAttempts
            });

       
    }

    // const userInOtpDoc=await otpModel.findOne({email,otpHash})

    // if (!userInOtpDoc){
    //     return res.status(401).json({
    //         message:"invalid OTP" 
    //  })
    // }

    
    const user = await usermodel.findOne({ email });
    
    
    if (!user) {
        return res.status(404).json({
            message: "user not found",
        });
    }
    
    await redis.del(`otp:${email}`)
    await redis.del(req.otpAttemptsKey);

    user.verified = true;

        await user.save();



    // const deleteOtpFromOtpModel=await otpModel.deleteMany({user:userInOtpDoc.user})    

        try{

    await emailQueue.add(
      "welcome-Email",
      {
        email,
        username:user.username
      },
      {
        attempts: 3,
    
        backoff: {
          type: "exponential",
          delay: 1000,
        },
    
        removeOnComplete: true,
    
        removeOnFail: {
          age: 3600,
          count: 1000,
        },
      }
    );
    
}catch(error){
    console.log("error in adding welcome email job to email queue",error)

}

    res.status(200).json({
        message:"Email Verified Successfully",
        user:{
            username:user.username,
            email:user.email,
            verified:user.verified
        }
    })

}

exports.resendOTP=async(req,res)=>{


const {email}=req.body;


const user=await usermodel.findOne(
    {email}
)

if(!user){
   return  res.status(404).json({
        message:"user not found"
    })
}

if(user.verified){
    return res.status(400).json({
        message:"user already verified"
    })
}

//without redis
// const userHavingOtpModel=await otpModel.findOne(
//     {email}
// )

// console.log("userHavingOtpModel",userHavingOtpModel)

// if(userHavingOtpModel){
//    return res.status(400).json({
//     message:"otp already sent to this email"
//    })     
// }

//with redis
 const otpRecord= await redis.get(`otp:${email}`)


if(otpRecord){
   return res.status(400).json({
    message:"otp already sent to this email"
   })     
}


const otp=generateOtp();
const generationId = crypto.randomUUID();

const otpHash = crypto.createHash("sha256").update(otp).digest("hex");

// const usersotp=await otpModel.create({
//         email,
//         user:user._id,
//         otpHash,
//     })

await redis.set(`otp:${email}` ,
  JSON.stringify({
    otpHash,
    generationId,
  }) , "EX",
  300)

// const emailHtml=generateEmailHtml(otp);


// await sendEmail(email,"your OTP verifictaion" ,`your otp code is ${otp}`,emailHtml)

try{

    await emailQueue.add(
      "send-otp",
      {
        email,
        otp,
        generationId
      },
      {
        attempts: 3,
    
        backoff: {
          type: "exponential",
          delay: 1000,
        },
    
        removeOnComplete: true,
    
        removeOnFail: {
          age: 3600,
          count: 1000,
        },
      }
    );

}catch(error){
    console.log("error in adding job to email queue",error)

    const currentOtp = await redis.get(`otp:${email}`);

  if (currentOtp) {
    const parsedOtp = JSON.parse(currentOtp);

    if (parsedOtp.generationId === generationId) {
      await redis.del(`otp:${email}`);
    }
  }

  throw error;
}


res.status(200).json({
        message:"Otp resend  Successfully",
        user:{
            username:user.username,
            email:user.email,
            verified:user.verified
        }
    })

}