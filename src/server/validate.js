const { z } = require("zod");

// Express middleware: validate req.body against a zod schema. On failure
// returns 400 with the first error message.
function validateBody(schema) {
    return (req, res, next) => {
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

const schemas = {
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
