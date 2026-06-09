import "dotenv/config";
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { ValidationPipe, Logger } from "@nestjs/common";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { AppModule } from "./app.module";
import { AllExceptionsFilter } from "./common/all-exceptions.filter";

// Parallel NestJS entry. Runs on a separate port from the Express server
// (default 3023 — Express stays on 3021) so we can develop the migration
// incrementally without taking the live service down. The new dashboard
// will be flipped over to this entry only when feature parity is reached.
async function bootstrap() {
    const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
    app.use(helmet());
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalFilters(new AllExceptionsFilter());
    app.set("trust proxy", 1);

    const port = Number(process.env.NEST_PORT || 3023);
    await app.listen(port, "127.0.0.1");
    Logger.log(`🧪 NestJS migration entry on :${port} (Express still serves :${process.env.PORT || 3021})`, "Bootstrap");
}

bootstrap().catch((err) => {
    console.error("Fatal during Nest bootstrap:", err);
    process.exit(1);
});
