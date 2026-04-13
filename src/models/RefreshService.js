const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const RefreshServiceSchema = new Schema({
    botId: { type: Schema.Types.ObjectId, ref: 'Bot', required: true },
    enabled: { type: Boolean, default: true },
    name: { type: String, default: 'Aloha Refresh' },
    url: { type: String, required: true },
    phoneField: { type: String, default: 'phone_number' }, // The parameter name expected by the service
    headers: { type: Schema.Types.Mixed, default: {} }, // Store headers as JSON
    method: { type: String, default: 'POST', enum: ['POST', 'GET'] },
    successKeyword: { type: String, default: '"status":true' }, // Look for this in response to determine success
    date: { type: Date, default: Date.now }
});

// One refresh service per bot
RefreshServiceSchema.index({ botId: 1 }, { unique: true });

module.exports = mongoose.model('RefreshService', RefreshServiceSchema);
