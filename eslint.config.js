import neostandard from 'neostandard'

export default [
  { ignores: ['**/dist/**', 'src/old/**'] },
  ...neostandard({ ts: true, filesTs: ['**/*.{ts,tsx}'] }),
  {
    files: ['**/*.{ts,tsx}', '**/*.{ts,tsx}'],
    rules: { curly: [2, 'all'], 'no-return-await': 2, '@stylistic/space-before-function-paren': 0 },
    // languageOptions: { globals: globals.node },
    linterOptions: { reportUnusedDisableDirectives: true }
  },
  {
    files: ['**/*.jsx', '**/*.tsx'],
    rules: {
      '@stylistic/jsx-quotes': [2, 'prefer-double']
    }
  },
  { languageOptions: { parserOptions: { project: true } } }
]
