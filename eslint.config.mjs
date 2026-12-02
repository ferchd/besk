import js from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";
export default tseslint.config(
  { ignores: ["target/**", "node_modules/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ["src/typescript/**/*.ts", "tests/typescript/**/*.ts", "tests/integration/**/*.ts"], languageOptions: { globals: globals.node } },
);
