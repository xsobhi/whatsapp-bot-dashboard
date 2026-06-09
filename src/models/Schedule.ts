import { Schema, model, Document, Types } from "mongoose";

export interface ISchedule extends Document {
    _id: Types.ObjectId;
    botId: Types.ObjectId;
    name: string;
    group: string;
    message: string;
    groups: string[];
    cron: string[];
    enabled: boolean;
    createdAt: Date;
    updatedAt: Date;
}

const ScheduleSchema = new Schema<ISchedule>({
    botId: { type: Schema.Types.ObjectId, ref: "Bot", required: true },
    name: { type: String, default: "" },
    group: { type: String, default: "" },
    message: { type: String, default: "" },
    groups: [String],
    cron: [String],
    enabled: { type: Boolean, default: true },
}, { timestamps: true });

ScheduleSchema.index({ botId: 1, group: 1 });

const Schedule = model<ISchedule>("Schedule", ScheduleSchema);
export default Schedule;
module.exports = Schedule;
module.exports.default = Schedule;
