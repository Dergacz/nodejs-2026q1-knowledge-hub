import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service';
import { CategoryService } from './category.service';
import { NotFoundError } from '../common/errors/app.errors';

describe('CategoryService', () => {
  let service: CategoryService;

  const prisma = {
    category: {
      findMany: vi.fn(),
      count: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: PrismaService, useValue: prisma },
        {
          provide: CategoryService,
          useFactory: (prismaService: PrismaService) =>
            new CategoryService(prismaService),
          inject: [PrismaService],
        },
      ],
    }).compile();

    service = module.get(CategoryService);
  });

  it('creates category', async () => {
    prisma.category.create.mockResolvedValue({
      id: 'c-1',
      name: 'Backend',
      description: 'desc',
    });

    const result = await service.create({
      name: 'Backend',
      description: 'desc',
    });

    expect(result.id).toBe('c-1');
  });

  it('returns paginated categories', async () => {
    prisma.category.findMany.mockResolvedValue([{ id: 'c-1' }]);
    prisma.category.count.mockResolvedValue(1);

    const result = await service.findAll({ page: '1', limit: '10' } as any);

    expect(result).toEqual({
      data: [{ id: 'c-1' }],
      total: 1,
      page: 1,
      limit: 10,
    });
  });

  it('throws NotFoundError for missing category', async () => {
    prisma.category.findUnique.mockResolvedValue(null);

    await expect(service.findOne('missing')).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('deletes existing category', async () => {
    prisma.category.findUnique.mockResolvedValue({
      id: 'c-1',
      name: 'Backend',
      description: 'desc',
    });
    prisma.category.delete.mockResolvedValue({ id: 'c-1' });

    await service.delete('c-1');

    expect(prisma.category.delete).toHaveBeenCalledWith({
      where: { id: 'c-1' },
    });
  });

  it('returns non-paginated categories when no page and limit are provided', async () => {
    prisma.category.findMany.mockResolvedValue([
      { id: 'c-1', name: 'Backend' },
    ]);

    const result = await service.findAll({
      sortBy: 'name',
      order: 'asc',
    } as any);

    expect(prisma.category.findMany).toHaveBeenCalledWith({
      orderBy: { name: 'asc' },
    });
    expect(result).toEqual([{ id: 'c-1', name: 'Backend' }]);
  });

  it('updates category after existence check', async () => {
    prisma.category.findUnique.mockResolvedValue({
      id: 'c-1',
      name: 'Old',
      description: 'Old desc',
    });
    prisma.category.update.mockResolvedValue({
      id: 'c-1',
      name: 'New',
      description: 'New desc',
    });

    const result = await service.update('c-1', {
      name: 'New',
      description: 'New desc',
    });

    expect(prisma.category.update).toHaveBeenCalledWith({
      where: { id: 'c-1' },
      data: { name: 'New', description: 'New desc' },
    });
    expect(result.name).toBe('New');
  });
});
