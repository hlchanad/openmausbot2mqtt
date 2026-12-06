import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["node_modules/**", ".husky/_/**"] },
  js.configs.recommended,
  { files: ["**/*.{js,mjs}"], languageOptions: { globals: globals.node } },
];
