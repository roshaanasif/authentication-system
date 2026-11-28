const app =require('./src/app')
const connect=require("./config/db")
const config=require('./config/config')
const {connectRedis}=require("./config/redis/redis")

connect();

connectRedis().then(() => {
  app.listen(config.PORT,()=>{
    console.log(`server running on port ${config.PORT}`);
  });
});
