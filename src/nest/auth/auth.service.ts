import { Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { InjectConnection } from "@nestjs/mongoose";
import { Connection } from "mongoose";
import * as bcrypt from "bcrypt";

// Hits the existing `users` collection directly via the Mongoose connection
// — no @Schema duplication. The Express side already owns the canonical
// model registration; we just read from the same collection.
interface UserDoc {
    _id: { toString(): string };
    username: string;
    password: string;
    role: string;
}

@Injectable()
export class AuthService {
    constructor(
        @InjectConnection() private readonly mongo: Connection,
        private readonly jwt: JwtService,
    ) {}

    async signIn(username: string, password: string): Promise<{ token: string; user: { userId: string; username: string; role: string } }> {
        const users = this.mongo.collection<UserDoc>("users");
        const user = await users.findOne({ username });
        if (!user) {
            // Equalize timing so attackers can't enumerate.
            await bcrypt.compare(password, "$2b$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalida");
            throw new UnauthorizedException("Invalid credentials");
        }
        const ok = await bcrypt.compare(password, user.password);
        if (!ok) throw new UnauthorizedException("Invalid credentials");

        const payload = { userId: String(user._id), username: user.username, role: user.role };
        const token = await this.jwt.signAsync(payload, { expiresIn: "7d" });
        return { token, user: payload };
    }
}
