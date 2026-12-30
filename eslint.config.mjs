import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
  {
    files: ["src/game/core/**/*.ts", "src/game/codec/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "react",
                "react-*",
                "next",
                "next/*",
                "@/components/*",
                "@/app/*",
                "@/game/render/*",
                "../render/*",
              ],
              message:
                "Core simulation and codec modules must stay pure TypeScript with zero UI/DOM/Canvas dependencies.",
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        { name: "window", message: "Core modules must not access DOM globals." },
        { name: "document", message: "Core modules must not access DOM globals." },
        { name: "localStorage", message: "Core modules must not access browser storage." },
        { name: "requestAnimationFrame", message: "Core modules must not depend on rAF." },
        { name: "HTMLCanvasElement", message: "Core modules must not depend on Canvas." },
      ],
      "no-restricted-properties": [
        "error",
        {
          object: "Math",
          property: "random",
          message: "Use deterministic Mulberry32 PRNG instead of Math.random() in core.",
        },
        {
          object: "Date",
          property: "now",
          message: "Use fixed-timestep ticks instead of Date.now() in core.",
        },
      ],
    },
  },
]);

export default eslintConfig;
