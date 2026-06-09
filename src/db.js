const mongoose = require("mongoose");
const logger = require("./logger");

const DEFAULT_URI = "mongodb://localhost:27017/whatsapp-bot";

// Connect to MongoDB with exponential-backoff retries and surface
// disconnect/reconnect lifecycle events so operators see what's happening.
function connectMongo(uri) {
    const mongoUri = uri || process.env.MONGO_URI || DEFAULT_URI;

    mongoose.connection.on("disconnected", () => {
        logger.warn("system", "⚠️ MongoDB disconnected");
    });
    mongoose.connection.on("reconnected", () => {
        logger.success("system", "✅ MongoDB reconnected");
    });
    mongoose.connection.on("error", (err) => {
        logger.error("system", "MongoDB error: " + (err?.message || err));
    });

    let attempt = 0;
    const attemptConnect = async () => {
        attempt++;
        try {
            await mongoose.connect(mongoUri, {
                serverSelectionTimeoutMS: 10000,
                socketTimeoutMS: 45000,
            });
            logger.info("system", "✅ Connected to MongoDB");
            attempt = 0;
        } catch (err) {
            const delay = Math.min(1000 * Math.pow(1.7, attempt - 1), 60000);
            logger.error("system", `MongoDB connect failed (attempt ${attempt}): ${err.message}. Retrying in ${Math.round(delay / 1000)}s.`);
            setTimeout(attemptConnect, delay);
        }
    };

    attemptConnect();
}

module.exports = { connectMongo };
