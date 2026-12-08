// Configuração do ESLint 9 em formato flat (TRD Adendo v1.78). Substitui o .eslintrc.cjs com as
// mesmas regras: recomendadas do ESLint e do typescript-eslint, regras dos hooks do React,
// react-refresh só a avisar, e o eslint-config-prettier por último (desliga as regras de
// formatação, que são do Prettier).
//
// Só os ficheiros .ts e .tsx são verificados, como antes com `eslint . --ext .ts,.tsx`.
import js from '@eslint/js'
import { defineConfig } from 'eslint/config'
import prettier from 'eslint-config-prettier'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig(
  {
    ignores: [
      'dist/',
      'dev-dist/',
      'dist-e2e/',
      'test-results/',
      'playwright-report/',
      'node_modules/',
      '**/*.{js,mjs,cjs}',
    ],
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs['recommended-latest'],
      prettier,
    ],
    plugins: { 'react-refresh': reactRefresh },
    languageOptions: {
      globals: { ...globals.browser, ...globals.es2021 },
    },
    rules: {
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
)
