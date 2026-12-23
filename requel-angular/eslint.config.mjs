// @ts-check
import tseslint from 'typescript-eslint';

/**
 * Minimal flat config (issue #147). Scoped to a single guardrail so it passes
 * clean on the existing code and does not become a mass-lint cleanup: keep
 * Optimus UI imports tree-shakeable by banning the bare `@openng/optimus-ui`
 * barrel. Per-component (`@openng/optimus-ui/button`) and per-module
 * (`@openng/optimus-ui/api`) imports stay allowed. The ruleset can grow in a later, dedicated lint-adoption ticket.
 *
 * The typescript-eslint plugin is registered (so pre-existing
 * `eslint-disable @typescript-eslint/...` directives in specs resolve) but its
 * rules are left OFF; unused-directive reporting is off for the same reason.
 */
export default tseslint.config({
  files: ['src/**/*.ts'],
  plugins: {
    '@typescript-eslint': tseslint.plugin,
  },
  languageOptions: {
    parser: tseslint.parser,
  },
  linterOptions: {
    reportUnusedDisableDirectives: 'off',
  },
  rules: {
    'no-restricted-imports': [
      'error',
      {
        paths: [
          {
            name: '@openng/optimus-ui',
            message:
              "Import from the per-component entrypoint (e.g. '@openng/optimus-ui/button'), not the '@openng/optimus-ui' barrel, to keep the production bundle tree-shakeable (#147).",
          },
        ],
      },
    ],
  },
});
