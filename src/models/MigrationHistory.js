const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const MigrationHistorySchema = new Schema({
    botId: { type: Schema.Types.ObjectId, ref: 'Bot', required: true },
    number: { type: String, required: true },
    name: { type: String },
    sourceGroup: { type: String },
    timestamp: { type: Date, default: Date.now },
}, { timestamps: true });

// Index for performance and searching
MigrationHistorySchema.index({ botId: 1, number: 1 });
MigrationHistorySchema.index({ botId: 1, timestamp: -1 });

module.exports = mongoose.model('MigrationHistory', MigrationHistorySchema);
