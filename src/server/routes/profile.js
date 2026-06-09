const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const User = require("../../models/User");
const { JWT_SECRET } = require("../../middleware/auth");
const { cookieDefaults } = require("../security");
const { validateBody, schemas } = require("../validate");

const COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

module.exports = (app) => {
    app.get("/profile", (req, res) => {
        res.render("profile", { title: "My Profile", page: "profile" });
    });

    app.put("/api/profile", validateBody(schemas.profile), async (req, res) => {
        try {
            const { username, password } = req.body;
            const updateData = {};
            if (username) {
                const existing = await User.findOne({ username, _id: { $ne: req.user.userId } });
                if (existing) return res.status(400).json({ error: "Username taken" });
                updateData.username = username;
            }
            if (password) updateData.password = await bcrypt.hash(password, 10);
            await User.findByIdAndUpdate(req.user.userId, updateData);

            if (username) {
                const token = jwt.sign(
                    { userId: req.user.userId, username, role: req.user.role },
                    JWT_SECRET,
                    { expiresIn: "7d" }
                );
                res.cookie("auth_token", token, { ...cookieDefaults, maxAge: COOKIE_MAX_AGE });
            }
            res.json({ success: true });
        } catch (e) {
            res.status(500).json({ error: e.message });
        }
    });
};
