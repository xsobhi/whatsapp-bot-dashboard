import { Body, Controller, Get, Post, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { AuthService } from "./auth.service";
import { LoginDto } from "./login.dto";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { CurrentUser, type CurrentUserPayload } from "../common/current-user.decorator";
import { AppConfig } from "../config/config.service";

const COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

@Controller("nest/api")
export class AuthController {
    constructor(
        private readonly auth: AuthService,
        private readonly cfg: AppConfig,
    ) {}

    @Post("login")
    async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response): Promise<{ success: true }> {
        const { token } = await this.auth.signIn(dto.username, dto.password);
        res.cookie("auth_token", token, {
            httpOnly: true,
            sameSite: "lax",
            secure: this.cfg.isProd,
            maxAge: COOKIE_MAX_AGE_MS,
        });
        return { success: true };
    }

    @Get("me")
    @UseGuards(JwtAuthGuard)
    me(@CurrentUser() user: CurrentUserPayload): CurrentUserPayload {
        return user;
    }
}
