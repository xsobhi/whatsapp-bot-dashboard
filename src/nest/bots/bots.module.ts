import { Module } from "@nestjs/common";
import { BotsController } from "./bots.controller";
import { AuthModule } from "../auth/auth.module";

@Module({
    imports: [AuthModule],
    controllers: [BotsController],
})
export class BotsModule {}
