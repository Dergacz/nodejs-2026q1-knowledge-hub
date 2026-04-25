/* eslint-disable prettier/prettier */
import { BadRequestException, ParseUUIDPipe } from '@nestjs/common';
import { describe, expect, it } from 'vitest';

describe('ParseUUIDPipe (built-in)', () => {
  const pipe = new ParseUUIDPipe();

  it('passes valid UUID through', async () => {
    const uuid = '550e8400-e29b-41d4-a716-446655440000';

    await expect(pipe.transform(uuid, { type: 'param', metatype: String, data: 'id' })).resolves.toBe(uuid);
  });

  it('throws BadRequestException for invalid value', async () => {
    await expect(
      pipe.transform('not-a-uuid', {
        type: 'param',
        metatype: String,
        data: 'id',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
