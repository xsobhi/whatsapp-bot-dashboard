const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const ScheduleSchema = new Schema({
    botId: { type: Schema.Types.ObjectId, ref: 'Bot', required: true },
    groups: [String],
    cron: [String],
    enabled: { type: Boolean, default: true }
});

module.exports = mongoose.model('Schedule', ScheduleSchema);
