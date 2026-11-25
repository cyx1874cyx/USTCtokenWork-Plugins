import { createRequire } from "node:module";

export const APP_VERSION = createRequire(import.meta.url)("../../package.json").version;
export const HTTP_USER_AGENT = `iBM Lab/${APP_VERSION}`;
export const userAgent = (purpose) => (purpose ? `${HTTP_USER_AGENT} ${purpose}` : HTTP_USER_AGENT);