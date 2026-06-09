const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ScheduleSchema = new Schema({
    botId: { type: Schema.Types.ObjectId, ref: 'Bot', required: true },
    name: { type: String, default: "" },
    group: { type: String, default: "" },
    message: { type: String, default: "" },
    groups: [String],
    cron: [String],
    enabled: { type: Boolean, default: true },
}, { timestamps: true });

ScheduleSchema.index({ botId: 1, group: 1 });

module.exports = mongoose.model('Schedule', ScheduleSchema);
