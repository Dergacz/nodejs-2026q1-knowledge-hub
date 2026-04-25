import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { UserRole } from '../common/enums';
import { PrismaService } from '../prisma/prisma.service';
import { UserService } from './user.service';

vi.mock('bcrypt', () => ({
  hash: vi.fn(),
  compare: vi.fn(),
}));

describe('UserService', () => {
  let service: UserService;

  const prisma = {
    user: {
      findMany: vi.fn(),
      count: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    article: {
      updateMany: vi.fn(),
    },
    comment: {
      deleteMany: vi.fn(),
    },
    $transaction: vi.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        {
          provide: PrismaService,
          useValue: prisma,
        },
        {
          provide: UserService,
          useFactory: (prismaService: PrismaService) =>
            new UserService(prismaService),
          inject: [PrismaService],
        },
      ],
    }).compile();

    service = module.get(UserService);
  });

  it('creates first user as admin and strips password from response', async () => {
    vi.mocked(bcrypt.hash).mockResolvedValue('hashed-password' as never);
    prisma.user.count.mockResolvedValue(0);
    prisma.user.create.mockResolvedValue({
      id: 'u-1',
      login: 'admin',
      role: UserRole.ADMIN,
      password: 'hashed-password',
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    });

    const result = await service.create({
      login: 'admin',
      password: 'plain',
    });

    expect(prisma.user.create).toHaveBeenCalledWith({
      data: {
        login: 'admin',
        password: 'hashed-password',
        role: UserRole.ADMIN,
      },
    });
    expect(result).toEqual({
      id: 'u-1',
      login: 'admin',
      role: UserRole.ADMIN,
      createdAt: Date.parse('2026-01-01T00:00:00Z'),
      updatedAt: Date.parse('2026-01-01T00:00:00Z'),
    });
    expect((result as Record<string, unknown>).password).toBeUndefined();
  });

  it('throws BadRequestException on duplicate login', async () => {
    vi.mocked(bcrypt.hash).mockResolvedValue('hashed-password' as never);
    prisma.user.count.mockResolvedValue(1);
    prisma.user.create.mockRejectedValue({ code: 'P2002' });

    await expect(
      service.create({
        login: 'taken',
        password: 'plain',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('throws NotFoundException when user not found', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(service.findOne('missing-id')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('updates password when old password is valid', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'u-1',
      login: 'john',
      password: 'old-hash',
      role: UserRole.VIEWER,
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    });
    vi.mocked(bcrypt.compare).mockResolvedValue(true as never);
    vi.mocked(bcrypt.hash).mockResolvedValue('new-hash' as never);
    prisma.user.update.mockResolvedValue({
      id: 'u-1',
      login: 'john',
      role: UserRole.VIEWER,
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T01:00:00Z'),
    });

    const result = await service.updatePassword('u-1', {
      oldPassword: 'old',
      newPassword: 'new',
    });

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u-1' },
      data: { password: 'new-hash' },
    });
    expect(result.login).toBe('john');
  });

  it('throws ForbiddenException when old password does not match', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'u-1',
      login: 'john',
      password: 'old-hash',
      role: UserRole.VIEWER,
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    });
    vi.mocked(bcrypt.compare).mockResolvedValue(false as never);

    await expect(
      service.updatePassword('u-1', {
        oldPassword: 'wrong',
        newPassword: 'new',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('throws NotFoundException on delete for unknown user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(service.delete('missing-id')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('deletes user in transaction and unlinks authored articles', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'u-1' });
    prisma.$transaction.mockImplementation(async (cb: any) =>
      cb({
        article: { updateMany: prisma.article.updateMany },
        comment: { deleteMany: prisma.comment.deleteMany },
        user: { delete: prisma.user.delete },
      }),
    );
    prisma.article.updateMany.mockResolvedValue({ count: 2 });
    prisma.comment.deleteMany.mockResolvedValue({ count: 1 });
    prisma.user.delete.mockResolvedValue({ id: 'u-1' });

    await service.delete('u-1');

    expect(prisma.article.updateMany).toHaveBeenCalledWith({
      where: { authorId: 'u-1' },
      data: { authorId: null },
    });
    expect(prisma.comment.deleteMany).toHaveBeenCalledWith({
      where: { authorId: 'u-1' },
    });
    expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: 'u-1' } });
  });

  it('returns paginated users when page/limit are provided', async () => {
    prisma.user.findMany.mockResolvedValue([
      {
        id: 'u-1',
        login: 'john',
        role: UserRole.VIEWER,
        createdAt: new Date('2026-01-01T00:00:00Z'),
        updatedAt: new Date('2026-01-01T00:00:00Z'),
      },
    ]);
    prisma.user.count.mockResolvedValue(1);

    const result = await service.findAll({
      page: '1',
      limit: '10',
      sortBy: 'createdAt',
      order: 'desc',
    } as any);

    expect(prisma.user.findMany).toHaveBeenCalledWith({
      orderBy: { createdAt: 'desc' },
      skip: 0,
      take: 10,
    });
    expect(result).toEqual({
      data: [
        {
          id: 'u-1',
          login: 'john',
          role: UserRole.VIEWER,
          createdAt: Date.parse('2026-01-01T00:00:00Z'),
          updatedAt: Date.parse('2026-01-01T00:00:00Z'),
        },
      ],
      total: 1,
      page: 1,
      limit: 10,
    });
  });

  it('returns non-paginated users when page/limit are absent', async () => {
    prisma.user.findMany.mockResolvedValue([
      {
        id: 'u-1',
        login: 'john',
        role: UserRole.ADMIN,
        createdAt: new Date('2026-01-01T00:00:00Z'),
        updatedAt: new Date('2026-01-01T00:00:00Z'),
      },
    ]);

    const result = await service.findAll({
      sortBy: 'login',
      order: 'asc',
    } as any);

    expect(prisma.user.findMany).toHaveBeenCalledWith({
      orderBy: { login: 'asc' },
    });
    expect(Array.isArray(result)).toBe(true);
  });

  it('returns user by login with password for auth flow', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'u-1',
      login: 'john',
      password: 'hash',
    });

    const result = await service.findByLoginWithPassword('john');

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { login: 'john' },
    });
    expect(result.password).toBe('hash');
  });

  it('updates role for an existing user', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'u-1',
      login: 'john',
      role: UserRole.VIEWER,
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    });
    prisma.user.update.mockResolvedValue({
      id: 'u-1',
      login: 'john',
      role: UserRole.EDITOR,
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T01:00:00Z'),
    });

    const result = await service.updateRole('u-1', UserRole.EDITOR);

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'u-1' },
      data: { role: UserRole.EDITOR },
    });
    expect(result.role).toBe(UserRole.EDITOR);
  });

  it('throws NotFoundException on updateRole for missing user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(
      service.updateRole('missing', UserRole.ADMIN),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('uses viewer role for non-first user when dto role is absent', async () => {
    vi.mocked(bcrypt.hash).mockResolvedValue('hashed-password' as never);
    prisma.user.count.mockResolvedValue(10);
    prisma.user.create.mockResolvedValue({
      id: 'u-2',
      login: 'viewer',
      role: UserRole.VIEWER,
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    });

    await service.create({ login: 'viewer', password: 'plain' });

    expect(prisma.user.create).toHaveBeenCalledWith({
      data: {
        login: 'viewer',
        password: 'hashed-password',
        role: UserRole.VIEWER,
      },
    });
  });

  it('rethrows unknown create errors', async () => {
    vi.mocked(bcrypt.hash).mockResolvedValue('hashed-password' as never);
    prisma.user.count.mockResolvedValue(1);
    prisma.user.create.mockRejectedValue(new Error('db unavailable'));

    await expect(
      service.create({ login: 'john', password: 'plain' }),
    ).rejects.toThrow('db unavailable');
  });

  it('throws NotFoundException when updating password for unknown user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(
      service.updatePassword('missing', {
        oldPassword: 'old',
        newPassword: 'new',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
