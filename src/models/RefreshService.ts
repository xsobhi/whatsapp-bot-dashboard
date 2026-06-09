import { Schema, model, Document, Types } from "mongoose";

export interface IRefreshService extends Document {
    _id: Types.ObjectId;
    botId: Types.ObjectId;
    name: string;
    prefix: string;
    enabled: boolean;
    url: string;
    phoneField: string;
    headers: Record<string, string>;
    method: "POST" | "GET";
    successKeyword: string;
    date: Date;
    updatedAt: Date;
}

const RefreshServiceSchema = new Schema<IRefreshService>({
    botId: { type: Schema.Types.ObjectId, ref: "Bot", required: true },
    name: { type: String, required: true },
    prefix: { type: String, required: true },
    enabled: { type: Boolean, default: true },
    url: { type: String, required: true },
    phoneField: { type: String, default: "phone_number" },
    headers: { type: Schema.Types.Mixed, default: {} },
    method: { type: String, default: "POST", enum: ["POST", "GET"] },
    successKeyword: { type: String, default: '"status":true' },
    date: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
});

RefreshServiceSchema.index({ botId: 1, prefix: 1 }, { unique: true });

const RefreshService = model<IRefreshService>("RefreshService", RefreshServiceSchema);
export default RefreshService;
module.exports = RefreshService;
module.exports.default = RefreshService;
