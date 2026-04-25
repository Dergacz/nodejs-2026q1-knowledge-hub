import { UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { JwtAuthGuard } from './jwt-auth.guard';

describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;

  const reflector = {
    getAllAndOverride: vi.fn(),
  };

  const jwtService = {
    verify: vi.fn(),
  };

  const makeContext = (authorization?: string) => {
    const request: any = {
      headers: {
        authorization,
      },
    };

    return {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as any;
  };

  beforeEach(() => {
    guard = new JwtAuthGuard(
      reflector as unknown as Reflector,
      jwtService as unknown as JwtService,
    );
  });

  it('allows public routes without token', () => {
    reflector.getAllAndOverride.mockReturnValue(true);

    expect(guard.canActivate(makeContext())).toBe(true);
    expect(jwtService.verify).not.toHaveBeenCalled();
  });

  it('allows valid bearer token and sets request.user', () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    jwtService.verify.mockReturnValue({
      userId: 'u-1',
      login: 'john',
      role: 'editor',
    });
    const ctx = makeContext('Bearer valid-token');

    expect(guard.canActivate(ctx)).toBe(true);
    expect(ctx.switchToHttp().getRequest().user).toEqual({
      userId: 'u-1',
      login: 'john',
      role: 'editor',
    });
  });

  it('throws UnauthorizedException on missing authorization header', () => {
    reflector.getAllAndOverride.mockReturnValue(false);

    expect(() => guard.canActivate(makeContext(undefined))).toThrow(
      UnauthorizedException,
    );
  });

  it('throws UnauthorizedException on malformed header', () => {
    reflector.getAllAndOverride.mockReturnValue(false);

    expect(() => guard.canActivate(makeContext('Token abc'))).toThrow(
      UnauthorizedException,
    );
  });

  it('throws UnauthorizedException on expired or invalid token', () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    jwtService.verify.mockImplementation(() => {
      throw new Error('expired');
    });

    expect(() => guard.canActivate(makeContext('Bearer bad-token'))).toThrow(
      UnauthorizedException,
    );
  });
});
