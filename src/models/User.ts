import { Schema, model, Document, Types } from "mongoose";

export interface IUser extends Document {
    _id: Types.ObjectId;
    username: string;
    password: string;
    role: "user" | "admin" | "SUPER_ADMIN";
    maxBots: number;
    settings: Record<string, unknown>;
    createdAt: Date;
    updatedAt: Date;
}

const UserSchema = new Schema<IUser>({
    username: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    role: { type: String, enum: ["user", "admin", "SUPER_ADMIN"], default: "user" },
    maxBots: { type: Number, default: 3 },
    settings: { type: Object, default: {} },
}, { timestamps: true });

const User = model<IUser>("User", UserSchema);
export default User;
module.exports = User;
module.exports.default = User;
