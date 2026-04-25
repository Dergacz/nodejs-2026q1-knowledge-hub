import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { ArticleStatus } from '../common/enums';
import { PrismaService } from '../prisma/prisma.service';
import { ArticleService } from './article.service';

describe('ArticleService', () => {
  let service: ArticleService;

  const prisma = {
    article: {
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
        {
          provide: PrismaService,
          useValue: prisma,
        },
        {
          provide: ArticleService,
          useFactory: (prismaService: PrismaService) =>
            new ArticleService(prismaService),
          inject: [PrismaService],
        },
      ],
    }).compile();

    service = module.get(ArticleService);
  });

  it('maps filters to prisma query', async () => {
    prisma.article.findMany.mockResolvedValue([]);

    await service.findAll(
      { status: ArticleStatus.DRAFT, categoryId: 'cat-1', tag: 'nestjs' },
      { sortBy: 'createdAt', order: 'desc' } as any,
    );

    expect(prisma.article.findMany).toHaveBeenCalledWith({
      where: {
        status: ArticleStatus.DRAFT,
        categoryId: 'cat-1',
        tags: { some: { name: 'nestjs' } },
      },
      orderBy: { createdAt: 'desc' },
      include: { tags: { select: { name: true } } },
    });
  });

  it('creates article with default draft status and tags connectOrCreate', async () => {
    prisma.article.create.mockResolvedValue({
      id: 'a-1',
      title: 'T',
      content: 'C',
      status: ArticleStatus.DRAFT,
      authorId: null,
      categoryId: null,
      tags: [{ name: 'nestjs' }],
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    });

    const result = await service.create({
      title: 'T',
      content: 'C',
      tags: ['nestjs'],
    });

    expect(prisma.article.create).toHaveBeenCalledWith({
      data: {
        title: 'T',
        content: 'C',
        status: ArticleStatus.DRAFT,
        authorId: null,
        categoryId: null,
        tags: {
          connectOrCreate: [
            {
              where: { name: 'nestjs' },
              create: { name: 'nestjs' },
            },
          ],
        },
      },
      include: { tags: { select: { name: true } } },
    });
    expect(result.status).toBe(ArticleStatus.DRAFT);
    expect(result.tags).toEqual(['nestjs']);
  });

  it('allows valid status transitions draft -> published -> archived', async () => {
    prisma.article.findUnique
      .mockResolvedValueOnce({ id: 'a-1', status: ArticleStatus.DRAFT })
      .mockResolvedValueOnce({ id: 'a-1', status: ArticleStatus.PUBLISHED });
    prisma.article.update
      .mockResolvedValueOnce({
        id: 'a-1',
        title: 'T',
        content: 'C',
        status: ArticleStatus.PUBLISHED,
        authorId: null,
        categoryId: null,
        tags: [],
        createdAt: new Date('2026-01-01T00:00:00Z'),
        updatedAt: new Date('2026-01-01T01:00:00Z'),
      })
      .mockResolvedValueOnce({
        id: 'a-1',
        title: 'T',
        content: 'C',
        status: ArticleStatus.ARCHIVED,
        authorId: null,
        categoryId: null,
        tags: [],
        createdAt: new Date('2026-01-01T00:00:00Z'),
        updatedAt: new Date('2026-01-01T02:00:00Z'),
      });

    const published = await service.update('a-1', {
      status: ArticleStatus.PUBLISHED,
    });
    const archived = await service.update('a-1', {
      status: ArticleStatus.ARCHIVED,
    });

    expect(published.status).toBe(ArticleStatus.PUBLISHED);
    expect(archived.status).toBe(ArticleStatus.ARCHIVED);
  });

  it('rejects invalid status transition draft -> archived', async () => {
    prisma.article.findUnique.mockResolvedValue({
      id: 'a-1',
      status: ArticleStatus.DRAFT,
    });

    await expect(
      service.update('a-1', { status: ArticleStatus.ARCHIVED }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('updates tags using set + connectOrCreate', async () => {
    prisma.article.findUnique.mockResolvedValue({
      id: 'a-1',
      status: ArticleStatus.DRAFT,
    });
    prisma.article.update.mockResolvedValue({
      id: 'a-1',
      title: 'T',
      content: 'C',
      status: ArticleStatus.DRAFT,
      authorId: null,
      categoryId: null,
      tags: [{ name: 'backend' }, { name: 'api' }],
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T01:00:00Z'),
    });

    await service.update('a-1', { tags: ['backend', 'api'] });

    expect(prisma.article.update).toHaveBeenCalledWith({
      where: { id: 'a-1' },
      data: {
        tags: {
          set: [],
          connectOrCreate: [
            { where: { name: 'backend' }, create: { name: 'backend' } },
            { where: { name: 'api' }, create: { name: 'api' } },
          ],
        },
      },
      include: { tags: { select: { name: true } } },
    });
  });

  it('throws NotFoundException for missing article on findOne', async () => {
    prisma.article.findUnique.mockResolvedValue(null);

    await expect(service.findOne('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('throws NotFoundException when deleting unknown article', async () => {
    prisma.article.findUnique.mockResolvedValue(null);

    await expect(service.delete('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('returns paginated article list', async () => {
    prisma.article.findMany.mockResolvedValue([
      {
        id: 'a-1',
        title: 'T',
        content: 'C',
        status: ArticleStatus.DRAFT,
        authorId: null,
        categoryId: null,
        tags: [],
        createdAt: new Date('2026-01-01T00:00:00Z'),
        updatedAt: new Date('2026-01-01T00:00:00Z'),
      },
    ]);
    prisma.article.count.mockResolvedValue(1);

    const result = await service.findAll({}, {
      page: '1',
      limit: '10',
      sortBy: 'createdAt',
      order: 'desc',
    } as any);

    expect(prisma.article.findMany).toHaveBeenCalledWith({
      where: {},
      orderBy: { createdAt: 'desc' },
      skip: 0,
      take: 10,
      include: { tags: { select: { name: true } } },
    });
    expect((result as any).total).toBe(1);
  });

  it('finds article by id', async () => {
    prisma.article.findUnique.mockResolvedValue({
      id: 'a-1',
      title: 'T',
      content: 'C',
      status: ArticleStatus.DRAFT,
      authorId: null,
      categoryId: null,
      tags: [{ name: 'nestjs' }],
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    });

    const result = await service.findOne('a-1');

    expect(result.id).toBe('a-1');
    expect(result.tags).toEqual(['nestjs']);
  });

  it('throws NotFoundException on update when article is missing', async () => {
    prisma.article.findUnique.mockResolvedValue(null);

    await expect(
      service.update('missing', { title: 'new' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('updates author/category relation connect and disconnect', async () => {
    prisma.article.findUnique.mockResolvedValue({
      id: 'a-1',
      status: ArticleStatus.DRAFT,
    });
    prisma.article.update.mockResolvedValue({
      id: 'a-1',
      title: 'T',
      content: 'C',
      status: ArticleStatus.DRAFT,
      authorId: 'u-1',
      categoryId: null,
      tags: [],
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T01:00:00Z'),
    });

    await service.update('a-1', { authorId: 'u-1', categoryId: null });

    expect(prisma.article.update).toHaveBeenCalledWith({
      where: { id: 'a-1' },
      data: {
        author: { connect: { id: 'u-1' } },
        category: { disconnect: true },
      },
      include: { tags: { select: { name: true } } },
    });
  });

  it('allows update when status remains unchanged', async () => {
    prisma.article.findUnique.mockResolvedValue({
      id: 'a-1',
      status: ArticleStatus.DRAFT,
    });
    prisma.article.update.mockResolvedValue({
      id: 'a-1',
      title: 'T',
      content: 'C',
      status: ArticleStatus.DRAFT,
      authorId: null,
      categoryId: null,
      tags: [],
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T01:00:00Z'),
    });

    const result = await service.update('a-1', { status: ArticleStatus.DRAFT });

    expect(result.status).toBe(ArticleStatus.DRAFT);
  });

  it('creates article without tags', async () => {
    prisma.article.create.mockResolvedValue({
      id: 'a-2',
      title: 'No tags',
      content: 'text',
      status: ArticleStatus.DRAFT,
      authorId: null,
      categoryId: null,
      tags: [],
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    });

    await service.create({ title: 'No tags', content: 'text' });

    expect(prisma.article.create).toHaveBeenCalledWith({
      data: {
        title: 'No tags',
        content: 'text',
        status: ArticleStatus.DRAFT,
        authorId: null,
        categoryId: null,
        tags: undefined,
      },
      include: { tags: { select: { name: true } } },
    });
  });

  it('deletes existing article', async () => {
    prisma.article.findUnique.mockResolvedValue({ id: 'a-1' });
    prisma.article.delete.mockResolvedValue({ id: 'a-1' });

    await service.delete('a-1');

    expect(prisma.article.delete).toHaveBeenCalledWith({
      where: { id: 'a-1' },
    });
  });
});
