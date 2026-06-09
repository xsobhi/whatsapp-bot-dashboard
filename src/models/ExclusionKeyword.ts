import { Schema, model, Document, Types } from "mongoose";

export interface IExclusionKeyword extends Document {
    _id: Types.ObjectId;
    botId: Types.ObjectId;
    keyword: string;
    date: Date;
}

const ExclusionKeywordSchema = new Schema<IExclusionKeyword>({
    botId: { type: Schema.Types.ObjectId, ref: "Bot", required: true },
    keyword: { type: String, required: true, lowercase: true },
    date: { type: Date, default: Date.now },
});

ExclusionKeywordSchema.index({ botId: 1, keyword: 1 }, { unique: true });

const ExclusionKeyword = model<IExclusionKeyword>("ExclusionKeyword", ExclusionKeywordSchema);
export default ExclusionKeyword;
module.exports = ExclusionKeyword;
module.exports.default = ExclusionKeyword;
