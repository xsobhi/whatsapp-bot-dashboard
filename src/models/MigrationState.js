const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const MigrationStateSchema = new Schema({
    botId: { type: Schema.Types.ObjectId, ref: 'Bot', required: true, unique: true },
    lastRun: { type: String }, // YYYY-MM-DD
    dailyCount: { type: Number, default: 0 },
    processedIds: [String]
});

module.exports = mongoose.model('MigrationState', MigrationStateSchema);
