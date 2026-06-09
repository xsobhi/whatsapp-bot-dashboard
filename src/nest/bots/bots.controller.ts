import { Controller, Get, UseGuards } from "@nestjs/common";
import { InjectConnection } from "@nestjs/mongoose";
import { Connection } from "mongoose";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CurrentUser, type CurrentUserPayload } from "../common/current-user.decorator";

interface BotDoc {
    _id: { toString(): string };
    platformId: string;
    name: string;
    status: string;
    platform: string;
    userId: { toString(): string };
}

// Read-only bot listing as the first migrated endpoint. Writes still go
// through the Express server until the equivalent Nest module is built.
@Controller("nest/api/bots")
@UseGuards(JwtAuthGuard)
export class BotsController {
    constructor(@InjectConnection() private readonly mongo: Connection) {}

    @Get()
    async list(@CurrentUser() user: CurrentUserPayload) {
        const collection = this.mongo.collection<BotDoc>("bots");
        const docs = await collection.find({ userId: { $exists: true } }).toArray();
        return docs
            .filter((d) => d.userId.toString() === user.userId)
            .map((d) => ({
                id: d.platformId,
                name: d.name,
                status: d.status,
                platform: d.platform || "whatsapp",
            }));
    }
}
