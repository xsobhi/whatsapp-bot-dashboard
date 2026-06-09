const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const MigrationStateSchema = new Schema({
    botId: { type: Schema.Types.ObjectId, ref: 'Bot', required: true },
    targetGroup: { type: String, default: "" },
    lastRun: { type: String }, // YYYY-MM-DD
    dailyCount: { type: Number, default: 0 },
    processedIds: [String],
}, { timestamps: true });

MigrationStateSchema.index({ botId: 1, targetGroup: 1 }, { unique: true });

module.exports = mongoose.model('MigrationState', MigrationStateSchema);
