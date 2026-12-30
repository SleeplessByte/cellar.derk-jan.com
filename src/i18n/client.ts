import { type Lang, TEXTS } from "./index";

export const lang = document.documentElement.lang as Lang;
export const t = TEXTS[lang];
