// Returns unique contacts across all the bot's groups. Used by the excluded
// members editor "pick from contacts" dialog. Capped + filtered for the
// region prefixes the migration uses, since that's the realistic working
// set for excluding people.
module.exports = (app) => {
    app.get("/api/contacts", async (req, res) => {
        if (!req.bot) return res.json({ contacts: [] });
        try {
            const members = await req.bot.getAllGroupMembers();
            // Dedupe by number, keep the first name seen.
            const seen = new Map();
            for (const m of members) {
                if (!m.number) continue;
                if (!seen.has(m.number)) seen.set(m.number, { number: m.number, name: m.name || m.number });
            }
            const contacts = Array.from(seen.values()).sort((a, b) => a.name.localeCompare(b.name));
            res.json({ contacts });
        } catch (err) {
            res.status(500).json({ error: err.message });
        }
    });
};
