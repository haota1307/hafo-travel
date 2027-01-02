import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const routeImports = {
  regex: "^(?:@/|(?:\\.\\./)+)app(?:/|$)",
  message:
    "Keep route composition in app. Move reusable code into a feature or shared module.",
};

const featureImports = {
  regex: "^(?:@/|(?:\\.\\./)+)features(?:/|$)",
  message: "Keep domain logic in features and pass data into shared modules.",
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      curly: ["error", "all"],
      "padding-line-between-statements": [
        "error",
        { blankLine: "always", prev: "*", next: "return" },
        { blankLine: "always", prev: ["function", "class"], next: "*" },
        {
          blankLine: "always",
          prev: "*",
          next: ["if", "for", "while", "do", "try", "switch"],
        },
        {
          blankLine: "always",
          prev: ["if", "for", "while", "do", "try", "switch"],
          next: "*",
        },
        { blankLine: "any", prev: "if", next: "if" },
      ],
    },
  },
  {
    files: ["features/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [routeImports] }],
    },
  },
  {
    files: ["components/shared/**/*.{ts,tsx}", "{lib,hooks}/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [routeImports, featureImports] },
      ],
    },
  },
  {
    files: ["components/ui/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            routeImports,
            featureImports,
            {
              regex:
                "^(?:@/components/|(?:\\.\\./)+(?:components/)?)shared(?:/|$)",
              message: "Compose UI primitives in components/shared.",
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
