import { Schema, model, Document, Types } from "mongoose";

export interface IExcludedMember extends Document {
    _id: Types.ObjectId;
    botId: Types.ObjectId;
    number: string;
    name: string;
    groups: string[];
    date: Date;
}

const ExcludedMemberSchema = new Schema<IExcludedMember>({
    botId: { type: Schema.Types.ObjectId, ref: "Bot", required: true },
    number: { type: String, required: true },
    name: { type: String, default: "Imported" },
    groups: [String],
    date: { type: Date, default: Date.now },
});

ExcludedMemberSchema.index({ botId: 1, number: 1 }, { unique: true });

const ExcludedMember = model<IExcludedMember>("ExcludedMember", ExcludedMemberSchema);
export default ExcludedMember;
module.exports = ExcludedMember;
module.exports.default = ExcludedMember;
