import 'reflect-metadata';
import { beforeEach, vi } from 'vitest';

process.env.CRYPT_SALT = process.env.CRYPT_SALT || '10';
process.env.JWT_SECRET_KEY = process.env.JWT_SECRET_KEY || 'unit-access-secret';
process.env.JWT_SECRET_REFRESH_KEY =
  process.env.JWT_SECRET_REFRESH_KEY || 'unit-refresh-secret';
process.env.TOKEN_EXPIRE_TIME = process.env.TOKEN_EXPIRE_TIME || '15m';
process.env.TOKEN_REFRESH_EXPIRE_TIME =
  process.env.TOKEN_REFRESH_EXPIRE_TIME || '7d';

beforeEach(() => {
  vi.resetAllMocks();
});
