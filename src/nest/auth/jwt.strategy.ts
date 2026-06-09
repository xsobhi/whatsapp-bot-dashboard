import { Injectable } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import type { Request } from "express";
import { AppConfig } from "../config/config.service";
import type { CurrentUserPayload } from "../common/current-user.decorator";

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, "jwt") {
    constructor(cfg: AppConfig) {
        super({
            jwtFromRequest: ExtractJwt.fromExtractors([
                (req: Request) => req?.cookies?.auth_token || null,
                ExtractJwt.fromAuthHeaderAsBearerToken(),
            ]),
            ignoreExpiration: false,
            secretOrKey: cfg.jwtSecret,
        });
    }

    // The Express server signs tokens with { userId, username, role } (no sub).
    // We accept either field so the Nest entry validates tokens minted by
    // the live Express side too — cross-stack SSO during the migration.
    async validate(payload: {
        sub?: string;
        userId?: string;
        username: string;
        role: string;
    }): Promise<CurrentUserPayload> {
        return {
            userId: payload.userId || payload.sub || "",
            username: payload.username,
            role: payload.role,
        };
    }
}
