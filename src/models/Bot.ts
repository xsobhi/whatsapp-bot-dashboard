import { Schema, model, Document, Types } from "mongoose";

export interface IBot extends Document {
    _id: Types.ObjectId;
    name: string;
    platform: "whatsapp" | "telegram";
    platformId: string;
    userId: Types.ObjectId;
    status: string;
    restartCount: number;
    quarantinedAt: Date | null;
    lastReadyAt: Date | null;
    config: Map<string, string>;
    files: {
        groups: string;
        message: string;
        source_groups: string;
        target_group: string;
        refresh_groups: string;
    };
    createdAt: Date;
    updatedAt: Date;
}

const BotSchema = new Schema<IBot>({
    name: { type: String, required: true },
    platform: { type: String, enum: ["whatsapp", "telegram"], default: "whatsapp" },
    platformId: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    status: { type: String, default: "disconnected" },
    restartCount: { type: Number, default: 0 },
    quarantinedAt: { type: Date, default: null },
    lastReadyAt: { type: Date, default: null },
    config: { type: Map, of: String, default: {} },
    files: {
        groups: { type: String, default: "" },
        message: { type: String, default: "" },
        source_groups: { type: String, default: "" },
        target_group: { type: String, default: "" },
        refresh_groups: { type: String, default: "" },
    },
}, { timestamps: true });

const Bot = model<IBot>("Bot", BotSchema);
export default Bot;
module.exports = Bot;
module.exports.default = Bot;
