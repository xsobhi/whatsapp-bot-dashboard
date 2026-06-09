import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import type { Application, Request, Response } from "express";
import User from "../../models/User";
import { JWT_SECRET } from "../../middleware/auth";
import { loginRateLimit, cookieDefaults } from "../security";
import { validateBody, schemas } from "../validate";

const COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

export default function register(app: Application): void {
    app.get("/login", (req: Request, res: Response) => {
        if (req.cookies["auth_token"]) return res.redirect("/");
        res.render("login", { title: "Login", page: "login" });
    });

    app.post("/api/login", loginRateLimit, validateBody(schemas.login), async (req: Request, res: Response) => {
        try {
            const { username, password } = req.body as { username: string; password: string };
            const user = await User.findOne({ username });
            if (!user) {
                await bcrypt.compare(password, "$2b$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalida");
                return res.status(401).json({ error: "Invalid credentials" });
            }
            const match = await bcrypt.compare(password, user.password);
            if (!match) return res.status(401).json({ error: "Invalid credentials" });
            const token = jwt.sign(
                { userId: user._id, username: user.username, role: user.role },
                JWT_SECRET,
                { expiresIn: "7d" },
            );
            res.cookie("auth_token", token, { ...cookieDefaults, maxAge: COOKIE_MAX_AGE });
            res.json({ success: true });
        } catch (e) {
            res.status(500).json({ error: (e as Error).message });
        }
    });

    app.get("/logout", (_req: Request, res: Response) => {
        res.clearCookie("auth_token", cookieDefaults);
        res.clearCookie("bot_id");
        res.redirect("/login");
    });
}

module.exports = register;
module.exports.default = register;
