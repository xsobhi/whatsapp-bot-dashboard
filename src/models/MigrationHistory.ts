import { Schema, model, Document, Types } from "mongoose";

export interface IMigrationHistory extends Document {
    _id: Types.ObjectId;
    botId: Types.ObjectId;
    number: string;
    name?: string;
    sourceGroup?: string;
    timestamp: Date;
    createdAt: Date;
    updatedAt: Date;
}

const MigrationHistorySchema = new Schema<IMigrationHistory>({
    botId: { type: Schema.Types.ObjectId, ref: "Bot", required: true },
    number: { type: String, required: true },
    name: { type: String },
    sourceGroup: { type: String },
    timestamp: { type: Date, default: Date.now },
}, { timestamps: true });

MigrationHistorySchema.index({ botId: 1, number: 1 });
MigrationHistorySchema.index({ botId: 1, timestamp: -1 });

const MigrationHistory = model<IMigrationHistory>("MigrationHistory", MigrationHistorySchema);
export default MigrationHistory;
module.exports = MigrationHistory;
module.exports.default = MigrationHistory;
