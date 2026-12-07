import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'src/wasm/pkg', 'public'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  jsxA11y.flatConfigs.recommended,
  {
    files: ['**/*.{ts,tsx,js,mjs}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  // Temporary per-file overrides for existing a11y gaps (G00 is no-behaviour-change).
  // Each block is owned by the named task: fix the issue, then delete the block.
  {
    // B15 must fix these a11y issues and delete this block.
    files: ['src/components/ComboInspector.tsx'],
    rules: {
      'jsx-a11y/click-events-have-key-events': 'off',
      'jsx-a11y/no-noninteractive-element-interactions': 'off',
      'jsx-a11y/no-static-element-interactions': 'off',
    },
  },
  {
    // B11 must fix these a11y issues and delete this block.
    files: ['src/components/HandDetailSheet.tsx'],
    rules: {
      'jsx-a11y/click-events-have-key-events': 'off',
      'jsx-a11y/no-noninteractive-element-interactions': 'off',
      'jsx-a11y/no-static-element-interactions': 'off',
    },
  },
  {
    // B15 must fix these a11y issues and delete this block.
    files: ['src/components/PostflopMatrix.tsx'],
    rules: {
      'jsx-a11y/role-supports-aria-props': 'off',
    },
  },
  {
    // B11 must fix these a11y issues and delete this block.
    files: ['src/components/PreflopMatrix.tsx'],
    rules: {
      'jsx-a11y/role-supports-aria-props': 'off',
    },
  },
  {
    // B16 must fix these a11y issues and delete this block.
    files: ['src/components/QuickGuideDrawer.tsx'],
    rules: {
      'jsx-a11y/click-events-have-key-events': 'off',
      'jsx-a11y/no-noninteractive-element-interactions': 'off',
    },
  },
);
