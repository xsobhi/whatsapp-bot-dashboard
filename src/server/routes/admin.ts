import bcrypt from "bcrypt";
import type { Application, Request, Response } from "express";
import User from "../../models/User";
import logger from "../../logger";
import { validateBody, schemas } from "../validate";

const USER_PROJECTION = "-password -settings";

function requireSuperAdmin(req: Request, res: Response): boolean {
    if (req.user?.role !== "SUPER_ADMIN") {
        res.status(403).json({ error: "Super Admin access required" });
        return false;
    }
    return true;
}

export default function register(app: Application): void {
    app.get("/admin/users", async (req: Request, res: Response) => {
        if (req.user?.role !== "SUPER_ADMIN") return res.status(403).send("Super Admin Access Only");
        const users = await User.find({}, USER_PROJECTION);
        res.render("admin-users", { title: "Manage Users", page: "admin-users", users });
    });

    app.get("/api/users", async (req: Request, res: Response) => {
        if (!requireSuperAdmin(req, res)) return;
        try {
            const users = await User.find({}, USER_PROJECTION).sort({ username: 1 }).lean();
            res.json(users);
        } catch (e) {
            res.status(500).json({ error: (e as Error).message });
        }
    });

    app.get("/admin/create-user", (req: Request, res: Response) => {
        if (req.user?.role !== "SUPER_ADMIN") return res.status(403).send("Super Admin Access Only");
        res.render("register", { title: "Create User", page: "create-user" });
    });

    app.post("/api/register", validateBody(schemas.register), async (req: Request, res: Response) => {
        if (!requireSuperAdmin(req, res)) return;
        try {
            const { username, password, role, maxBots } = req.body as {
                username: string; password: string; role?: string; maxBots?: number;
            };
            if (await User.findOne({ username })) return res.status(400).json({ error: "Username taken" });
            const hashedPassword = await bcrypt.hash(password, 10);
            await User.create({
                username,
                password: hashedPassword,
                role: (role || "user") as "user" | "admin",
                maxBots: maxBots ?? 3,
            });
            logger.info("audit", `User created: ${username} (role=${role || "user"}) by ${req.user!.username}`);
            res.json({ success: true });
        } catch (e) {
            res.status(500).json({ error: (e as Error).message });
        }
    });

    app.put("/api/users/:id", validateBody(schemas.updateUser), async (req: Request, res: Response) => {
        if (!requireSuperAdmin(req, res)) return;
        try {
            const { username, password, role, maxBots } = req.body as {
                username?: string; password?: string; role?: string; maxBots?: number;
            };
            const updateData: Record<string, unknown> = {};
            if (username) {
                const existing = await User.findOne({ username, _id: { $ne: req.params.id } });
                if (existing) return res.status(400).json({ error: "Username taken" });
                updateData.username = username;
            }
            if (password) updateData.password = await bcrypt.hash(password, 10);
            if (role) updateData.role = role;
            if (maxBots !== undefined) updateData.maxBots = maxBots;
            await User.findByIdAndUpdate(req.params.id, updateData);
            logger.info("audit", `User ${req.params.id} updated by ${req.user!.username}`);
            res.json({ success: true });
        } catch (e) {
            res.status(500).json({ error: (e as Error).message });
        }
    });

    app.delete("/api/users/:id", async (req: Request, res: Response) => {
        if (!requireSuperAdmin(req, res)) return;
        try {
            if (req.params.id === req.user!.userId) return res.status(400).json({ error: "Cannot delete yourself" });
            await User.findByIdAndDelete(req.params.id);
            logger.info("audit", `User ${req.params.id} deleted by ${req.user!.username}`);
            res.json({ success: true });
        } catch (e) {
            res.status(500).json({ error: (e as Error).message });
        }
    });

    app.post("/api/restart-system", async (req: Request, res: Response) => {
        if (!requireSuperAdmin(req, res)) return;
        try {
            logger.warn("audit", `System restart requested by ${req.user!.username} (id=${req.user!.userId}) from ip=${req.ip}`);
            res.json({ success: true, message: "System restarting..." });
            setTimeout(() => process.exit(1), 1000);
        } catch (err) {
            res.status(500).json({ error: (err as Error).message });
        }
    });
}

module.exports = register;
module.exports.default = register;
