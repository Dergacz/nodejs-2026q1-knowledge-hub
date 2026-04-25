import { ForbiddenException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { UserRole } from '../common/enums';
import { PrismaService } from '../prisma/prisma.service';
import { UserService } from '../user/user.service';
import { AuthService } from './auth.service';

vi.mock('bcrypt', () => ({
  compare: vi.fn(),
}));

vi.mock('node:crypto', () => ({
  randomUUID: vi.fn(),
}));

describe('AuthService', () => {
  let service: AuthService;

  const userService = {
    create: vi.fn(),
    findByLoginWithPassword: vi.fn(),
  };

  const jwtService = {
    sign: vi.fn(),
    verify: vi.fn(),
    decode: vi.fn(),
  };

  const prisma = {
    refreshToken: {
      create: vi.fn(),
      findUnique: vi.fn(),
      delete: vi.fn(),
      deleteMany: vi.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: UserService, useValue: userService },
        { provide: JwtService, useValue: jwtService },
        { provide: PrismaService, useValue: prisma },
        {
          provide: AuthService,
          useFactory: (
            userServiceInstance: UserService,
            jwtServiceInstance: JwtService,
            prismaService: PrismaService,
          ) =>
            new AuthService(
              userServiceInstance,
              jwtServiceInstance,
              prismaService,
            ),
          inject: [UserService, JwtService, PrismaService],
        },
      ],
    }).compile();

    service = module.get(AuthService);
  });

  it('delegates signup to user service', async () => {
    userService.create.mockResolvedValue({ id: 'u-1' });

    const result = await service.signup({ login: 'john', password: 'pwd' });

    expect(userService.create).toHaveBeenCalledWith({
      login: 'john',
      password: 'pwd',
    });
    expect(result).toEqual({ id: 'u-1' });
  });

  it('throws ForbiddenException when login user does not exist', async () => {
    userService.findByLoginWithPassword.mockResolvedValue(null);

    await expect(
      service.login({ login: 'john', password: 'pwd' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('throws ForbiddenException when password does not match', async () => {
    userService.findByLoginWithPassword.mockResolvedValue({
      id: 'u-1',
      login: 'john',
      password: 'hash',
      role: UserRole.VIEWER,
    });
    vi.mocked(bcrypt.compare).mockResolvedValue(false as never);

    await expect(
      service.login({ login: 'john', password: 'pwd' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('generates access and refresh tokens on successful login', async () => {
    userService.findByLoginWithPassword.mockResolvedValue({
      id: 'u-1',
      login: 'john',
      password: 'hash',
      role: UserRole.EDITOR,
    });
    vi.mocked(bcrypt.compare).mockResolvedValue(true as never);
    vi.mocked(randomUUID).mockReturnValue('jti-1' as never);
    jwtService.sign
      .mockReturnValueOnce('access-token')
      .mockReturnValueOnce('refresh-token');
    jwtService.decode.mockReturnValue({ exp: 1_800_000_000 });
    prisma.refreshToken.create.mockResolvedValue({ jti: 'jti-1' });

    const tokens = await service.login({ login: 'john', password: 'pwd' });

    expect(tokens).toEqual({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
    });
    expect(jwtService.sign).toHaveBeenCalledTimes(2);
    expect(prisma.refreshToken.create).toHaveBeenCalledWith({
      data: {
        jti: 'jti-1',
        userId: 'u-1',
        expiresAt: new Date(1_800_000_000 * 1000),
      },
    });
  });

  it('throws ForbiddenException for invalid refresh token', async () => {
    jwtService.verify.mockImplementation(() => {
      throw new Error('expired');
    });

    await expect(service.refresh('invalid-refresh')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('throws ForbiddenException when refresh token has no jti', async () => {
    jwtService.verify.mockReturnValue({
      userId: 'u-1',
      login: 'john',
      role: UserRole.VIEWER,
    });

    await expect(service.refresh('refresh')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('throws ForbiddenException when refresh token is missing in db', async () => {
    jwtService.verify.mockReturnValue({
      userId: 'u-1',
      login: 'john',
      role: UserRole.VIEWER,
      jti: 'jti-1',
    });
    prisma.refreshToken.findUnique.mockResolvedValue(null);

    await expect(service.refresh('refresh')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rotates refresh token', async () => {
    jwtService.verify.mockReturnValue({
      userId: 'u-1',
      login: 'john',
      role: UserRole.VIEWER,
      jti: 'jti-old',
    });
    prisma.refreshToken.findUnique.mockResolvedValue({ jti: 'jti-old' });
    prisma.refreshToken.delete.mockResolvedValue({ jti: 'jti-old' });
    vi.mocked(randomUUID).mockReturnValue('jti-new' as never);
    jwtService.sign
      .mockReturnValueOnce('access-new')
      .mockReturnValueOnce('refresh-new');
    jwtService.decode.mockReturnValue({ exp: 1_800_000_001 });
    prisma.refreshToken.create.mockResolvedValue({ jti: 'jti-new' });

    const tokens = await service.refresh('refresh-old');

    expect(prisma.refreshToken.delete).toHaveBeenCalledWith({
      where: { jti: 'jti-old' },
    });
    expect(tokens).toEqual({
      accessToken: 'access-new',
      refreshToken: 'refresh-new',
    });
  });

  it('logout is idempotent for invalid token', async () => {
    jwtService.verify.mockImplementation(() => {
      throw new Error('invalid');
    });

    await expect(service.logout('bad')).resolves.toBeUndefined();
    expect(prisma.refreshToken.deleteMany).not.toHaveBeenCalled();
  });

  it('logout removes refresh token when jti is present', async () => {
    jwtService.verify.mockReturnValue({ jti: 'jti-1' });
    prisma.refreshToken.deleteMany.mockResolvedValue({ count: 1 });

    await service.logout('refresh');

    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({
      where: { jti: 'jti-1' },
    });
  });

  it('logout does not delete token when payload has no jti', async () => {
    jwtService.verify.mockReturnValue({ userId: 'u-1' });

    await service.logout('refresh');

    expect(prisma.refreshToken.deleteMany).not.toHaveBeenCalled();
  });

  it('uses fallback refresh expiration when decode has no exp', async () => {
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);

    userService.findByLoginWithPassword.mockResolvedValue({
      id: 'u-2',
      login: 'kate',
      password: 'hash',
      role: UserRole.VIEWER,
    });
    vi.mocked(bcrypt.compare).mockResolvedValue(true as never);
    vi.mocked(randomUUID).mockReturnValue('jti-fallback' as never);
    jwtService.sign
      .mockReturnValueOnce('access')
      .mockReturnValueOnce('refresh');
    jwtService.decode.mockReturnValue(null);
    prisma.refreshToken.create.mockResolvedValue({ jti: 'jti-fallback' });

    await service.login({ login: 'kate', password: 'pwd' });

    expect(prisma.refreshToken.create).toHaveBeenCalledWith({
      data: {
        jti: 'jti-fallback',
        userId: 'u-2',
        expiresAt: new Date(1_700_000_000_000 + 7 * 24 * 60 * 60 * 1000),
      },
    });

    nowSpy.mockRestore();
  });
});
