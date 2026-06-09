const bcrypt = require("bcrypt");
const User = require("../../models/User");
const logger = require("../../logger");
const { validateBody, schemas } = require("../validate");

const USER_PROJECTION = "-password -settings";

function requireSuperAdmin(req, res) {
    if (req.user.role !== "SUPER_ADMIN") {
        res.status(403).json({ error: "Super Admin access required" });
        return false;
    }
    return true;
}

module.exports = (app) => {
    app.get("/admin/users", async (req, res) => {
        if (req.user.role !== "SUPER_ADMIN") return res.status(403).send("Super Admin Access Only");
        const users = await User.find({}, USER_PROJECTION);
        res.render("admin-users", { title: "Manage Users", page: "admin-users", users });
    });

    app.get("/api/users", async (req, res) => {
        if (!requireSuperAdmin(req, res)) return;
        try {
            // Strip the `settings` field at the API boundary — operators don't
            // need (and shouldn't see) each other's preferences.
            const users = await User.find({}, USER_PROJECTION).sort({ username: 1 }).lean();
            res.json(users);
        } catch (e) {
            res.status(500).json({ error: e.message });
        }
    });

    app.get("/admin/create-user", (req, res) => {
        if (req.user.role !== "SUPER_ADMIN") return res.status(403).send("Super Admin Access Only");
        res.render("register", { title: "Create User", page: "create-user" });
    });

    app.post("/api/register", validateBody(schemas.register), async (req, res) => {
        if (!requireSuperAdmin(req, res)) return;
        try {
            const { username, password, role, maxBots } = req.body;
            if (await User.findOne({ username })) return res.status(400).json({ error: "Username taken" });
            const hashedPassword = await bcrypt.hash(password, 10);
            await User.create({
                username,
                password: hashedPassword,
                role: role || "user",
                maxBots: maxBots ?? 3,
            });
            logger.info("audit", `User created: ${username} (role=${role || "user"}) by ${req.user.username}`);
            res.json({ success: true });
        } catch (e) {
            res.status(500).json({ error: e.message });
        }
    });

    app.put("/api/users/:id", validateBody(schemas.updateUser), async (req, res) => {
        if (!requireSuperAdmin(req, res)) return;
        try {
            const { username, password, role, maxBots } = req.body;
            const updateData = {};
            if (username) {
                const existing = await User.findOne({ username, _id: { $ne: req.params.id } });
                if (existing) return res.status(400).json({ error: "Username taken" });
                updateData.username = username;
            }
            if (password) updateData.password = await bcrypt.hash(password, 10);
            if (role) updateData.role = role;
            if (maxBots !== undefined) updateData.maxBots = maxBots;
            await User.findByIdAndUpdate(req.params.id, updateData);
            logger.info("audit", `User ${req.params.id} updated by ${req.user.username}`);
            res.json({ success: true });
        } catch (e) {
            res.status(500).json({ error: e.message });
        }
    });

    app.delete("/api/users/:id", async (req, res) => {
        if (!requireSuperAdmin(req, res)) return;
        try {
            if (req.params.id === req.user.userId) return res.status(400).json({ error: "Cannot delete yourself" });
            await User.findByIdAndDelete(req.params.id);
            logger.info("audit", `User ${req.params.id} deleted by ${req.user.username}`);
            res.json({ success: true });
        } catch (e) {
            res.status(500).json({ error: e.message });
        }
    });

    app.post("/api/restart-system", async (req, res) => {
        if (!requireSuperAdmin(req, res)) return;
        try {
            logger.warn("audit", `System restart requested by ${req.user.username} (id=${req.user.userId}) from ip=${req.ip}`);
            res.json({ success: true, message: "System restarting..." });
            setTimeout(() => process.exit(1), 1000);
        } catch (err) {
            res.status(500).json({ error: err.message });
        }
    });
};
