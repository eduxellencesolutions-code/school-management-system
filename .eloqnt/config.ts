import { defineConfig } from '@eloqnt/cli'

export default defineConfig({
  srcPath: './src',
  messages: {
    path: './messages',
    locales: 'infer',
    sourceLocale: 'en',
    format: 'json',
  },
  lint: {
    overrides: [
      // All namespaces used via useTranslations() with dynamic keys
      { keys: 'gate.*', rules: { 'orphan-message': 'off' } },
      { keys: 'attPdf.*', rules: { 'orphan-message': 'off' } },
      { keys: 'billLabels.*', rules: { 'orphan-message': 'off' } },
      { keys: 'sc.*', rules: { 'orphan-message': 'off' } },
      { keys: 'classesPage.*', rules: { 'orphan-message': 'off' } },
      { keys: 'studentsPage.*', rules: { 'orphan-message': 'off' } },
      { keys: 'scoresPage.*', rules: { 'orphan-message': 'off' } },
      { keys: 'newClass.*', rules: { 'orphan-message': 'off' } },
      { keys: 'studentNew.*', rules: { 'orphan-message': 'off' } },
      { keys: 'stuEdit.*', rules: { 'orphan-message': 'off' } },
      { keys: 'parentCard.*', rules: { 'orphan-message': 'off' } },
      { keys: 'reportDetail.*', rules: { 'orphan-message': 'off' } },
      { keys: 'repProfile.*', rules: { 'orphan-message': 'off' } },
      { keys: 'notifications.*', rules: { 'orphan-message': 'off' } },
      { keys: 'auth.login.*', rules: { 'orphan-message': 'off' } },
      { keys: 'auth.reset.*', rules: { 'orphan-message': 'off' } },
    ],
  },
})