const mongoose = require('mongoose');

const Schema = mongoose.Schema;

const BotSchema = new Schema({
    name: { type: String, required: true },
    platform: { type: String, enum: ['whatsapp', 'telegram'], default: 'whatsapp' },
    platformId: { type: String, required: true, unique: true }, 
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true }, // Linked to User
    status: { type: String, default: 'disconnected' },
    config: {
        type: Map,
        of: String
    },
    // Files content stored as strings (migration from file system)
    files: {
        groups: { type: String, default: "" },
        message: { type: String, default: "" },
        source_groups: { type: String, default: "" },
        target_group: { type: String, default: "" },
        refresh_groups: { type: String, default: "" }
    },
    config: { type: Map, of: String, default: {} },
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Bot', BotSchema);
