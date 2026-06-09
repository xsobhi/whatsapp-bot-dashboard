import jwt from "jsonwebtoken";
import crypto from "crypto";
import type { Request, Response, NextFunction } from "express";

let JWT_SECRET: string = process.env.JWT_SECRET || "";
if (!JWT_SECRET) {
    if (process.env.NODE_ENV === "production") {
        console.error("FATAL: JWT_SECRET environment variable is required in production.");
        process.exit(1);
    }
    JWT_SECRET = crypto.randomBytes(32).toString("hex");
    console.warn("[auth] Using ephemeral JWT_SECRET (set JWT_SECRET env var for production).");
}

export const authMiddleware = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const token = req.cookies["auth_token"];

    if (!token) {
        if (req.path.startsWith("/api/") && !req.path.startsWith("/api/login") && !req.path.startsWith("/api/register")) {
            res.status(401).json({ error: "Unauthorized" });
            return;
        }
        if (!req.path.startsWith("/login") && !req.path.startsWith("/register") && !req.path.startsWith("/public")) {
            res.redirect("/login");
            return;
        }
        next();
        return;
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET) as { userId: string };
        const User = require("../models/User").default;
        const user = await User.findById(decoded.userId).select("-password");

        if (!user) {
            res.clearCookie("auth_token");
            res.redirect("/login");
            return;
        }

        req.user = {
            userId: user._id.toString(),
            username: user.username,
            role: user.role,
            maxBots: user.maxBots,
        };
        res.locals.user = req.user;
        next();
    } catch {
        res.clearCookie("auth_token");
        if (req.path.startsWith("/api/")) {
            res.status(401).json({ error: "Invalid Token" });
            return;
        }
        res.redirect("/login");
    }
};

export { JWT_SECRET };
module.exports = { authMiddleware, JWT_SECRET };
