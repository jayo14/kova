import path from "path";
import { Config } from "@remotion/cli/config";

// Remocn components import from "@/…", which points at src/.
Config.overrideWebpackConfig((config) => ({
  ...config,
  resolve: { ...config.resolve, alias: { ...config.resolve?.alias, "@": path.join(process.cwd(), "src") } },
}));
