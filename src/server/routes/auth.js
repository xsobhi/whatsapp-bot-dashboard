const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const User = require("../../models/User");
const { JWT_SECRET } = require("../../middleware/auth");
const { loginRateLimit, cookieDefaults } = require("../security");
const { validateBody, schemas } = require("../validate");

const COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 days

module.exports = (app) => {
    app.get("/login", (req, res) => {
        if (req.cookies["auth_token"]) return res.redirect("/");
        res.render("login", { title: "Login", page: "login" });
    });

    app.post("/api/login", loginRateLimit, validateBody(schemas.login), async (req, res) => {
        try {
            const { username, password } = req.body;
            const user = await User.findOne({ username });
            // Same response for "no such user" and "bad password" so attackers can't enumerate.
            if (!user) {
                await bcrypt.compare(password, "$2b$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalida");
                return res.status(401).json({ error: "Invalid credentials" });
            }
            const match = await bcrypt.compare(password, user.password);
            if (!match) return res.status(401).json({ error: "Invalid credentials" });
            const token = jwt.sign(
                { userId: user._id, username: user.username, role: user.role },
                JWT_SECRET,
                { expiresIn: "7d" }
            );
            res.cookie("auth_token", token, { ...cookieDefaults, maxAge: COOKIE_MAX_AGE });
            res.json({ success: true });
        } catch (e) {
            res.status(500).json({ error: e.message });
        }
    });

    app.get("/logout", (req, res) => {
        res.clearCookie("auth_token", cookieDefaults);
        res.clearCookie("bot_id");
        res.redirect("/login");
    });
};
