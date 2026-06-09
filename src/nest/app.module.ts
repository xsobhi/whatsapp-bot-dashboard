import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { AppConfigModule } from "./config/config.module";
import { AppConfig } from "./config/config.service";
import { HealthModule } from "./health/health.module";
import { AuthModule } from "./auth/auth.module";
import { BotsModule } from "./bots/bots.module";

@Module({
    imports: [
        AppConfigModule,
        MongooseModule.forRootAsync({
            imports: [AppConfigModule],
            inject: [AppConfig],
            useFactory: (cfg: AppConfig) => ({
                uri: cfg.mongoUri,
                serverSelectionTimeoutMS: 8000,
            }),
        }),
        HealthModule,
        AuthModule,
        BotsModule,
    ],
})
export class AppModule {}
