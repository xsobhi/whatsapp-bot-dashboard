const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ExcludedMemberSchema = new Schema({
    botId: { type: Schema.Types.ObjectId, ref: 'Bot', required: true },
    number: { type: String, required: true },
    name: { type: String, default: 'Imported' },
    groups: [String],
    date: { type: Date, default: Date.now }
});

// Prevent duplicates per bot
ExcludedMemberSchema.index({ botId: 1, number: 1 }, { unique: true });

module.exports = mongoose.model('ExcludedMember', ExcludedMemberSchema);
