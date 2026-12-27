const {app} = require("./src/app");
const connect = require("./config/db");
const config = require("./config/config");
const { connectRedis } = require("./config/redis/redis");

const startServer = async () => {
  try {
    await connect();

    await connectRedis();

    app.listen(config.PORT, () => {
      console.log(`Server running on port ${config.PORT}`);
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();