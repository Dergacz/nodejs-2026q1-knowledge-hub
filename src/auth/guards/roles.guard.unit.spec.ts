import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { UserRole } from '../../common/enums';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  let guard: RolesGuard;

  const reflector = {
    getAllAndOverride: vi.fn(),
  };

  const makeContext = (user?: { role: string }) =>
    ({
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    }) as any;

  beforeEach(() => {
    guard = new RolesGuard(reflector as unknown as Reflector);
  });

  it('allows access for public route', () => {
    reflector.getAllAndOverride.mockReturnValueOnce(true);

    expect(guard.canActivate(makeContext())).toBe(true);
  });

  it('allows when no @Roles metadata is set', () => {
    reflector.getAllAndOverride
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(undefined);

    expect(guard.canActivate(makeContext())).toBe(true);
  });

  it('allows user with required role', () => {
    reflector.getAllAndOverride
      .mockReturnValueOnce(false)
      .mockReturnValueOnce([UserRole.EDITOR, UserRole.ADMIN]);

    expect(guard.canActivate(makeContext({ role: UserRole.EDITOR }))).toBe(
      true,
    );
  });

  it('throws ForbiddenException when user context is missing', () => {
    reflector.getAllAndOverride
      .mockReturnValueOnce(false)
      .mockReturnValueOnce([UserRole.ADMIN]);

    expect(() => guard.canActivate(makeContext(undefined))).toThrow(
      ForbiddenException,
    );
  });

  it('throws ForbiddenException for insufficient role', () => {
    reflector.getAllAndOverride
      .mockReturnValueOnce(false)
      .mockReturnValueOnce([UserRole.ADMIN]);

    expect(() =>
      guard.canActivate(makeContext({ role: UserRole.VIEWER })),
    ).toThrow(ForbiddenException);
  });
});
