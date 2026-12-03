// @ts-check
import tseslint from 'typescript-eslint';
import angular from 'angular-eslint';

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'coverage/**',
      '.angular/**',
      '.claude/**',
      'storybook-static/**',
      'node_modules/**',
      'public/**',
      '**/*.d.ts',
    ],
  },
  {
    files: ['**/*.ts'],
    extends: [
      ...tseslint.configs.recommended,
      ...tseslint.configs.stylistic,
      ...angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/directive-selector': [
        'error',
        {
          type: 'attribute',
          prefix: 'app',
          style: 'camelCase',
        },
      ],
      '@angular-eslint/component-selector': [
        'error',
        {
          type: 'element',
          prefix: 'app',
          style: 'kebab-case',
        },
      ],
	  "@angular-eslint/component-class-suffix": "error",
	  "@angular-eslint/directive-class-suffix": "error",
	  "@angular-eslint/use-lifecycle-interface": "error",
      '@angular-eslint/prefer-standalone': 'off',
      '@typescript-eslint/consistent-type-definitions': ['error', 'interface'],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
        },
      ],
    },
  },
  {
    files: ['**/*.html'],
    extends: [
      ...angular.configs.templateRecommended,
      ...angular.configs.templateAccessibility,
    ],
    rules: {
      // Icon-only buttons: appIconAction renders the icon and sets the translated aria-label/tooltip.
      '@angular-eslint/template/elements-content': [
        'error',
        { allowList: ['aria-label', 'innerHTML', 'innerText', 'outerHTML', 'textContent', 'appIconAction', 'appModalAction'] },
      ],
      '@angular-eslint/template/label-has-associated-control': [
        'error',
        {
          controlComponents: [
            'nz-select',
            'nz-date-picker',
            'nz-range-picker',
            'nz-input-number',
            'nz-switch',
            'nz-time-picker',
            'nz-cascader',
            'nz-tree-select',
            'nz-autocomplete',
            'nz-rate',
            'nz-slider',
            'app-mb-bank-account-select',
            'app-mb-base-price-list-select',
            'app-mb-product-select',
            'app-mb-warehouse-select',
            'app-ip-entity-picker',
            'app-ip-sku-picker',
          ],
          labelComponents: [
            {
              inputs: ['for', 'htmlFor', 'nzId'],
              selector: 'label',
            },
          ],
        },
      ],
    },
  }
);
