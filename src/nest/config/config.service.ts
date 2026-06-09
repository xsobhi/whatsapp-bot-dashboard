import { Injectable } from "@nestjs/common";

@Injectable()
export class AppConfig {
    readonly port = Number(process.env.NEST_PORT || 3023);
    readonly mongoUri = process.env.MONGO_URI || "";
    readonly jwtSecret = this.requireJwtSecret();
    readonly isProd = process.env.NODE_ENV === "production";

    private requireJwtSecret(): string {
        const s = process.env.JWT_SECRET;
        if (!s) {
            if (process.env.NODE_ENV === "production") {
                throw new Error("JWT_SECRET is required in production");
            }
            return "dev-only-do-not-use-in-production";
        }
        return s;
    }
}
