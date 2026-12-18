import typescript from "@typescript-eslint/parser";
export default [{
  files:["backend/**/*.ts","frontend/**/*.ts","frontend/**/*.tsx","tests/**/*.ts","playwright.config.ts"],
  ignores:["**/.next/**","**/node_modules/**","**/next-env.d.ts"],
  languageOptions:{parser:typescript,parserOptions:{ecmaFeatures:{jsx:true},sourceType:"module"}},
  rules:{
    "no-constant-condition":["error",{checkLoops:false}],
    "no-debugger":"error",
    "no-dupe-keys":"error",
    "no-fallthrough":"error",
    "no-unreachable":"error"
  }
}];
