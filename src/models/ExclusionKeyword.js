const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ExclusionKeywordSchema = new Schema({
    botId: { type: Schema.Types.ObjectId, ref: 'Bot', required: true },
    keyword: { type: String, required: true, lowercase: true },
    date: { type: Date, default: Date.now }
});

// Prevent duplicate keywords per bot
ExclusionKeywordSchema.index({ botId: 1, keyword: 1 }, { unique: true });

module.exports = mongoose.model('ExclusionKeyword', ExclusionKeywordSchema);
