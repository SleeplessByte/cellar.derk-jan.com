// @ts-check
import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import astro from "eslint-plugin-astro";
import globals from "globals";
import tseslint from "typescript-eslint";

// Safari drops the list role of a list with `list-style: none`.
const listRoles = { ol: ["list"], ul: ["list"] };

export default defineConfig([
  globalIgnores(["dist/", ".astro/", ".netlify/"]),
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ["**/*.js", "**/*.mjs"],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["tests/**/*.ts"],
    rules: {
      // The test runner waits for these itself.
      "@typescript-eslint/no-floating-promises": [
        "error",
        {
          allowForKnownSafeCalls: [
            {
              from: "package",
              package: "node:test",
              name: ["test", "describe", "suite", "it"],
            },
          ],
        },
      ],
    },
  },
  ...astro.configs.recommended,
  ...astro.configs["jsx-a11y-recommended"],
  {
    // With type information, the Astro parser writes a temporary .tsx file
    // next to each component, which the dev server picks up.
    files: ["**/*.js", "**/*.mjs", "**/*.astro", "**/*.astro/*"],
    extends: [tseslint.configs.disableTypeChecked],
  },
  {
    files: ["**/*.astro"],
    rules: {
      // The frontmatter is TypeScript, which `astro check` checks.
      ...tseslint.configs.eslintRecommended.rules,
      "astro/jsx-a11y/no-redundant-roles": ["error", listRoles],
    },
  },
  {
    rules: {
      curly: ["error", "all"],
      "no-restricted-syntax": [
        "error",
        {
          selector: "JSXAttribute[name.name='aria-label']",
          message:
            "Many translation tools skip aria-label. Use aria-labelledby with an element of the class sr-only.",
        },
        {
          selector:
            "ExpressionStatement > AssignmentExpression[operator=/^(\\?\\?|\\|\\||&&)=$/][right.type=/^(Call|Await)Expression$/]",
          message: "Use an if statement.",
        },
      ],
    },
  },
]);
