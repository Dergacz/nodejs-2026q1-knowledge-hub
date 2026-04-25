import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.unit.spec.ts'],
    exclude: ['test/**', 'node_modules/**', 'dist/**'],
    globals: true,
    environment: 'node',
    setupFiles: ['src/test/setup-unit.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov', 'html'],
      include: [
        'src/**/*.service.ts',
        'src/**/*.guard.ts',
        'src/**/*.dto.ts',
        'src/**/*.interceptor.ts',
      ],
      exclude: ['src/prisma/prisma.service.ts'],
      thresholds: {
        lines: 90,
        branches: 85,
      },
    },
  },
});
