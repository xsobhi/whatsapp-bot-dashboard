// Index for per-locale dictionaries. Add a locale here when adding a new
// translation file.

import { en } from "./dict-en";
import { ar } from "./dict-ar";

export { en, ar };
export type Locale = "en" | "ar";
export const dicts: Record<Locale, typeof en> = { en, ar };
export type Dict = typeof en;
export type TKey = keyof Dict;
