import { normalizeBasePath } from "./webutil.js";

export interface AppConfig {
  port: number;
  basePath: string;
  storageDir: string;
  appName: string;
}

export function loadConfig(): AppConfig {
  return {
    port: Number(process.env.PORT ?? "8080"),
    basePath: normalizeBasePath(process.env.BASE_PATH),
    storageDir: process.env.STORAGE_DIR ?? "/storage",
    appName: process.env.APP_NAME ?? "chronos",
  };
}
