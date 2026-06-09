import { Schema, model, Document, Types } from "mongoose";

export interface IMigrationState extends Document {
    _id: Types.ObjectId;
    botId: Types.ObjectId;
    targetGroup: string;
    lastRun?: string;
    dailyCount: number;
    processedIds: string[];
    createdAt: Date;
    updatedAt: Date;
}

const MigrationStateSchema = new Schema<IMigrationState>({
    botId: { type: Schema.Types.ObjectId, ref: "Bot", required: true },
    targetGroup: { type: String, default: "" },
    lastRun: { type: String },
    dailyCount: { type: Number, default: 0 },
    processedIds: [String],
}, { timestamps: true });

MigrationStateSchema.index({ botId: 1, targetGroup: 1 }, { unique: true });

const MigrationState = model<IMigrationState>("MigrationState", MigrationStateSchema);
export default MigrationState;
module.exports = MigrationState;
module.exports.default = MigrationState;
