const translations = {
    en: require("./en"),
    ar: require("./ar"),
};

function get(lang, key) {
    return (translations[lang] && translations[lang][key]) || translations.en[key] || key;
}

function middleware(req, res, next) {
    let lang = "en";
    if (req.headers.cookie) {
        const match = req.headers.cookie.match(/lang=([^;]+)/);
        if (match) lang = match[1];
    }
    req.lang = lang === "ar" ? "ar" : "en";
    res.locals.lang = req.lang;
    res.locals.dir = req.lang === "ar" ? "rtl" : "ltr";
    res.locals.t = (key) => get(req.lang, key);
    res.locals.version = Date.now();
    next();
}

module.exports = { get, middleware };
