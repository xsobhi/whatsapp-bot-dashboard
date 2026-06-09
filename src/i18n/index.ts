import type { Request, Response, NextFunction } from "express";

type Dict = Record<string, string>;
const translations: Record<string, Dict> = {
    en: require("./en"),
    ar: require("./ar"),
};

export function get(lang: string, key: string): string {
    return (translations[lang] && translations[lang][key]) || translations.en[key] || key;
}

export function middleware(req: Request, res: Response, next: NextFunction): void {
    let lang = "en";
    if (req.headers.cookie) {
        const match = req.headers.cookie.match(/lang=([^;]+)/);
        if (match) lang = match[1];
    }
    req.lang = lang === "ar" ? "ar" : "en";
    res.locals.lang = req.lang;
    res.locals.dir = req.lang === "ar" ? "rtl" : "ltr";
    res.locals.t = (key: string) => get(req.lang!, key);
    res.locals.version = Date.now();
    next();
}

module.exports = { get, middleware };
