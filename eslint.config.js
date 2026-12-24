import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
  },
  {
    // shadcn/ui 与 tRPC provider 按设计同文件导出组件、变体和 hooks。
    files: ['src/components/ui/**/*.{ts,tsx}', 'src/providers/trpc.tsx'],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    // 模板骨架屏只在首次挂载时计算一次随机宽度，不参与游戏状态。
    files: ['src/components/ui/sidebar.tsx'],
    rules: {
      'react-hooks/purity': 'off',
    },
  },
])
