import { z, ZodSchema } from "zod";
import type { Request, Response, NextFunction, RequestHandler } from "express";

export function validateBody<T>(schema: ZodSchema<T>): RequestHandler {
    return (req: Request, res: Response, next: NextFunction) => {
        const result = schema.safeParse(req.body);
        if (!result.success) {
            const first = result.error.issues?.[0];
            const msg = first ? `${first.path.join(".") || "body"}: ${first.message}` : "Invalid request";
            return res.status(400).json({ error: msg });
        }
        req.body = result.data;
        next();
    };
}

const username = z.string().trim().min(2).max(64);
const password = z.string().min(4).max(256);

export const schemas = {
    login: z.object({ username, password }),
    register: z.object({
        username,
        password,
        role: z.enum(["user", "admin"]).optional(),
        maxBots: z.coerce.number().int().min(1).max(100).optional(),
    }),
    updateUser: z.object({
        username: username.optional(),
        password: password.optional(),
        role: z.enum(["user", "admin", "SUPER_ADMIN"]).optional(),
        maxBots: z.coerce.number().int().min(1).max(100).optional(),
    }),
    profile: z.object({
        username: username.optional(),
        password: password.optional(),
    }),
    createBot: z.object({
        name: z.string().trim().min(1).max(64),
        platform: z.enum(["whatsapp", "telegram"]).optional(),
    }),
};

module.exports = { validateBody, schemas };
