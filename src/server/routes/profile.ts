import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import type { Application, Request, Response } from "express";
import User from "../../models/User";
import { JWT_SECRET } from "../../middleware/auth";
import { cookieDefaults } from "../security";
import { validateBody, schemas } from "../validate";

const COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

export default function register(app: Application): void {
    app.get("/profile", (_req: Request, res: Response) => {
        res.render("profile", { title: "My Profile", page: "profile" });
    });

    app.put("/api/profile", validateBody(schemas.profile), async (req: Request, res: Response) => {
        try {
            const { username, password } = req.body as { username?: string; password?: string };
            const updateData: Record<string, unknown> = {};
            if (username) {
                const existing = await User.findOne({ username, _id: { $ne: req.user!.userId } });
                if (existing) return res.status(400).json({ error: "Username taken" });
                updateData.username = username;
            }
            if (password) updateData.password = await bcrypt.hash(password, 10);
            await User.findByIdAndUpdate(req.user!.userId, updateData);

            if (username) {
                const token = jwt.sign(
                    { userId: req.user!.userId, username, role: req.user!.role },
                    JWT_SECRET,
                    { expiresIn: "7d" },
                );
                res.cookie("auth_token", token, { ...cookieDefaults, maxAge: COOKIE_MAX_AGE });
            }
            res.json({ success: true });
        } catch (e) {
            res.status(500).json({ error: (e as Error).message });
        }
    });
}

module.exports = register;
module.exports.default = register;
