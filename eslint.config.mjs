// @ts-check
// Lint chặt cho repo TypeScript (vòng 4). Agent KHÔNG được tắt luật ở file này;
// cần bỏ qua một dòng thì viết: // eslint-disable-next-line <tên-luật> -- <lý do>
// (thiếu lý do là lỗi, xem reportUnusedDisableDirectives và eslint-comments bên dưới).
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import nextVitals from 'eslint-config-next/core-web-vitals';
import importX from 'eslint-plugin-import-x';
import vitest from '@vitest/eslint-plugin';
import playwright from 'eslint-plugin-playwright';

// Các file logic thuần: không được biết tới Nest, Prisma, HTTP. Thêm file mới vào đây.
const PURE_FILES = [
  'apps/api/src/common/error-codes.ts',
  'apps/api/src/common/app-error.ts',
  'apps/api/src/common/keyset.ts',
  'apps/api/src/config/env.ts',
  'apps/api/src/access/permissions.ts',
  'apps/api/src/contribution/contribution.ts',
  'apps/api/src/auth/token.ts',
  'apps/api/src/evidence/content-hash.ts',
  'apps/api/src/archive/anonymize.ts',
  'apps/api/src/tasks/transitions.ts',
  'apps/web/src/lib/constants.ts',
  'apps/web/src/lib/format.ts',
  'apps/web/src/lib/nav.ts',
];

const NO_PARENT_IMPORT = {
  patterns: [
    {
      regex: '^\\.\\.(/|$)',
      message: 'Không import "../". Dùng "#src/..." (api) hoặc "@/..." (web).',
    },
  ],
};

const NO_URL_LITERAL = [
  {
    selector: 'Literal[value=/^https?:\\/\\/|localhost|127\\.0\\.0\\.1/]',
    message: 'Không hardcode URL/host. Đọc từ env qua module config.',
  },
  {
    selector: 'TemplateElement[value.raw=/https?:\\/\\/|localhost|127\\.0\\.0\\.1/]',
    message: 'Không hardcode URL/host. Đọc từ env qua module config.',
  },
];

// Câu đọc danh sách chỉ viết trong <module>-queries.ts (có ca EXPLAIN ở test/e2e/sql-plan.e2e-spec.ts).
// Service/controller gọi builder; findMany() trống hoặc viết tay where/orderBy tại chỗ là lỗi lint.
const NO_INLINE_LIST_QUERY = [
  {
    selector: "CallExpression[callee.property.name='findMany'][arguments.length=0]",
    message: 'findMany() không điều kiện đọc cả bảng. Viết builder trong <module>-queries.ts.',
  },
  {
    selector: "CallExpression[callee.property.name='findMany'] > ObjectExpression.arguments",
    message:
      'Câu findMany viết trong <module>-queries.ts kèm 1 ca ở sql-plan.e2e-spec.ts; service chỉ gọi hàm đó.',
  },
];
const SERVICE_FILES = ['apps/api/src/**/*.service.ts', 'apps/api/src/**/*.controller.ts'];

const TS_FILES = ['**/*.{ts,tsx}'];
const TEST_FILES = ['**/*.spec.ts', '**/*.e2e-spec.ts', '**/test/e2e/**/*.ts'];
const BROWSER_E2E_FILES = ['apps/web/e2e/**/*.ts'];

export default tseslint.config(
  {
    ignores: [
      'eslint.config.mjs',
      '**/dist/**',
      '**/.next/**',
      '**/src/generated/**',
      '**/next-env.d.ts',
      '**/node_modules/**',
      '**/.venv/**',
      '**/playwright-report/**',
      '**/test-results/**',
      'load/**', // kịch bản k6 chạy trong runtime riêng của k6 (biến __ENV), không phải Node
    ],
  },
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
  js.configs.recommended,
  // Bộ luật có kiểu (đọc tsconfig): bắt promise quên await, so sánh vô nghĩa, any lan ra...
  ...tseslint.configs.strictTypeChecked.map((c) => ({ ...c, files: TS_FILES })),
  ...tseslint.configs.stylisticTypeChecked.map((c) => ({ ...c, files: TS_FILES })),
  {
    files: TS_FILES,
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  ...nextVitals.map((c) => ({ ...c, files: ['apps/web/**/*.{ts,tsx}'] })),
  { settings: { next: { rootDir: 'apps/web/' } } },
  {
    files: ['apps/api/**/*.ts'],
    plugins: { 'import-x': importX },
    rules: {
      'import-x/no-cycle': ['error', { maxDepth: 10 }], // vòng import = thiết kế sai lớp
      'import-x/no-duplicates': 'error',
      'import-x/no-self-import': 'error',
      // Hàm export của api phải ghi rõ kiểu trả về: đó là hợp đồng giữa các lớp.
      '@typescript-eslint/explicit-module-boundary-types': 'error',
    },
  },
  {
    files: ['**/*.{ts,tsx,mjs}'],
    languageOptions: { globals: { ...globals.node } },
    rules: {
      'no-restricted-imports': ['error', NO_PARENT_IMPORT],
      'no-restricted-syntax': ['error', ...NO_URL_LITERAL],
      eqeqeq: ['error', 'always'],
      curly: ['error', 'all'],
      'no-console': ['error', { allow: ['warn', 'error'] }],
      'no-param-reassign': 'error',
      'no-nested-ternary': 'error',
      'prefer-template': 'error',
      'object-shorthand': 'error',
      complexity: ['error', 10], // quá 10 đường rẽ nhánh thì tách hàm
      'max-depth': ['error', 3],
      'max-lines': ['error', { max: 400, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    files: SERVICE_FILES,
    rules: { 'no-restricted-syntax': ['error', ...NO_URL_LITERAL, ...NO_INLINE_LIST_QUERY] },
  },
  {
    files: TS_FILES,
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/max-params': ['error', { max: 5 }],
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      // '' và false là giá trị thật cần thay (vd biến env rỗng), nên vẫn cho dùng || với chuỗi và boolean.
      '@typescript-eslint/prefer-nullish-coalescing': [
        'error',
        { ignorePrimitives: { string: true, boolean: true } },
      ],
      '@typescript-eslint/naming-convention': [
        'error',
        { selector: 'default', format: ['camelCase'], leadingUnderscore: 'allow' },
        { selector: 'import', format: null },
        { selector: 'variable', format: ['camelCase', 'UPPER_CASE', 'PascalCase'] },
        { selector: 'function', format: ['camelCase', 'PascalCase'] }, // PascalCase = React component
        { selector: 'parameter', format: ['camelCase'], leadingUnderscore: 'allow' },
        { selector: 'typeLike', format: ['PascalCase'] },
        { selector: 'enumMember', format: ['UPPER_CASE', 'PascalCase'] },
        // Khoá JSON, header HTTP, cột DB (snake_case, 'content-type') giữ nguyên tên gốc.
        { selector: ['objectLiteralProperty', 'typeProperty'], format: null },
        {
          selector: 'classProperty',
          modifiers: ['static', 'readonly'],
          format: ['UPPER_CASE', 'camelCase'],
        },
      ],
      // Nest dùng decorator + class rỗng (module); luật này chỉ ồn ở đó.
      '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
    },
  },
  {
    // Script dòng lệnh (seed, công cụ) được in ra màn hình.
    files: ['**/seed.ts', '**/scripts/**/*.ts'],
    rules: { 'no-console': 'off' },
  },
  {
    files: ['**/*.mjs'],
    ...tseslint.configs.disableTypeChecked,
  },
  {
    files: PURE_FILES,
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...NO_PARENT_IMPORT.patterns,
            {
              group: ['@nestjs/*', '@prisma/*', '#src/generated/*', 'express', 'socket.io'],
              message: 'File logic thuần không được phụ thuộc framework hay DB.',
            },
          ],
        },
      ],
    },
  },
  {
    files: TEST_FILES,
    plugins: { vitest },
    rules: {
      ...vitest.configs.recommended.rules,
      'vitest/no-focused-tests': 'error', // quên .only là CI chỉ chạy 1 test
      'vitest/no-disabled-tests': 'error', // .skip phải xoá hoặc sửa, không để mục
      'vitest/expect-expect': 'error',
      'vitest/no-conditional-expect': 'error',
      'vitest/valid-title': 'error',
      // Test đọc body JSON từ HTTP nên cho phép any ở đây (và chỉ ở đây).
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
      'max-lines': 'off',
    },
  },
  {
    // URL trong test là DỮ LIỆU mẫu (link minh chứng, URL giả), không phải cấu hình.
    // helpers.ts không nằm trong danh sách này: địa chỉ API vẫn phải đọc từ env.
    files: ['**/*.spec.ts', '**/*.e2e-spec.ts'],
    rules: { 'no-restricted-syntax': 'off' },
  },
  {
    files: BROWSER_E2E_FILES,
    ...playwright.configs['flat/recommended'],
    rules: {
      ...playwright.configs['flat/recommended'].rules,
      'playwright/no-wait-for-timeout': 'error', // không chờ bằng sleep
      'playwright/no-force-option': 'error',
      'playwright/prefer-web-first-assertions': 'error',
      'playwright/no-raw-locators': 'error', // tìm theo vai trò/nhãn như người dùng, không theo CSS
      'playwright/no-focused-test': 'error',
      'playwright/no-skipped-test': 'error',
    },
  },
);
