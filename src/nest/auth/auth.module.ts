import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { AuthService } from "./auth.service";
import { AuthController } from "./auth.controller";
import { JwtStrategy } from "./jwt.strategy";
import { AppConfigModule } from "../config/config.module";
import { AppConfig } from "../config/config.service";

@Module({
    imports: [
        AppConfigModule,
        PassportModule,
        JwtModule.registerAsync({
            imports: [AppConfigModule],
            inject: [AppConfig],
            useFactory: (cfg: AppConfig) => ({ secret: cfg.jwtSecret }),
        }),
    ],
    providers: [AuthService, JwtStrategy],
    controllers: [AuthController],
    exports: [AuthService, JwtStrategy, PassportModule],
})
export class AuthModule {}
