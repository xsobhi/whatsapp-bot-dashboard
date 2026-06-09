// One-off admin tools. Run with:
//   node scripts/admin-tools.js list
//   node scripts/admin-tools.js reset <username> [newPassword]
//   node scripts/admin-tools.js set-max <username> <maxBots>
require("dotenv").config();
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const User = require("../src/models/User");
const Bot = require("../src/models/Bot");

const URI = process.env.MONGO_URI || "mongodb://localhost:27017/whatsapp-bot";

async function main() {
    await mongoose.connect(URI);
    const cmd = process.argv[2];

    if (cmd === "list") {
        const users = await User.find({}, "-password").lean();
        for (const u of users) {
            const bots = await Bot.countDocuments({ userId: u._id });
            console.log(
                `  ${u.username.padEnd(20)} role=${(u.role || "user").padEnd(12)} maxBots=${u.maxBots ?? "(unset)"}` +
                `  bots=${bots}  id=${u._id}`,
            );
        }
    } else if (cmd === "reset") {
        const username = process.argv[3];
        const provided = process.argv[4];
        if (!username) { console.error("usage: reset <username> [newPassword]"); process.exit(1); }
        const u = await User.findOne({ username });
        if (!u) { console.error(`no user named "${username}"`); process.exit(1); }
        const plain = provided || crypto.randomBytes(9).toString("base64url");
        u.password = await bcrypt.hash(plain, 10);
        await u.save();
        console.log(`✅ password reset for ${username}`);
        console.log(`   new password: ${plain}`);
    } else if (cmd === "set-max") {
        const username = process.argv[3];
        const max = Number(process.argv[4]);
        if (!username || !Number.isFinite(max)) { console.error("usage: set-max <username> <maxBots>"); process.exit(1); }
        const u = await User.findOneAndUpdate({ username }, { maxBots: max });
        if (!u) { console.error(`no user named "${username}"`); process.exit(1); }
        console.log(`✅ ${username}.maxBots = ${max}`);
    } else {
        console.log("usage:");
        console.log("  node scripts/admin-tools.js list");
        console.log("  node scripts/admin-tools.js reset <username> [newPassword]");
        console.log("  node scripts/admin-tools.js set-max <username> <maxBots>");
    }

    await mongoose.disconnect();
}

main().catch((err) => { console.error(err); process.exit(1); });
