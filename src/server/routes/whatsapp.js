module.exports = (app) => {
    app.get("/api/whatsapp-groups", async (req, res) => {
        if (!req.bot) return res.json([]);
        const groups = await req.bot.getGroups();
        res.json(groups);
    });

    app.get("/api/member-info/:number", async (req, res) => {
        if (!req.bot) return res.json({ name: "", groups: [] });
        const info = await req.bot.getMemberInfo(req.params.number);
        res.json(info);
    });
};
