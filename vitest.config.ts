import {offlineReport} from "./vite.report";
import { defineConfig, configDefaults } from "vitest/config";
export default defineConfig({
  plugins: [offlineReport()],
  test: { exclude: [...configDefaults.exclude, "e2e/**"] },
});
