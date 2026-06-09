import { Controller, Get } from "@nestjs/common";
import { InjectConnection } from "@nestjs/mongoose";
import { Connection } from "mongoose";

@Controller("nest")
export class HealthController {
    constructor(@InjectConnection() private readonly mongo: Connection) {}

    @Get("healthz")
    healthz(): { ok: true; ts: string; entry: "nest" } {
        return { ok: true, ts: new Date().toISOString(), entry: "nest" };
    }

    @Get("readyz")
    readyz(): { ok: boolean; mongo: number; uptime_s: number; entry: "nest" } {
        return {
            ok: this.mongo.readyState === 1,
            mongo: this.mongo.readyState,
            uptime_s: Math.round(process.uptime()),
            entry: "nest",
        };
    }

    @Get("version")
    version(): { entry: "nest"; node_env: string; v: string } {
        return {
            entry: "nest",
            node_env: process.env.NODE_ENV || "development",
            v: "0.1.0-migration",
        };
    }
}
