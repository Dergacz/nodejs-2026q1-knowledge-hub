import { UnprocessableEntityException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service';
import { CommentService } from './comment.service';
import { NotFoundError } from '../common/errors/app.errors';

describe('CommentService', () => {
  let service: CommentService;

  const prisma = {
    article: {
      findUnique: vi.fn(),
    },
    comment: {
      findMany: vi.fn(),
      count: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: PrismaService, useValue: prisma },
        {
          provide: CommentService,
          useFactory: (prismaService: PrismaService) =>
            new CommentService(prismaService),
          inject: [PrismaService],
        },
      ],
    }).compile();

    service = module.get(CommentService);
  });

  it('throws UnprocessableEntityException when article does not exist', async () => {
    prisma.article.findUnique.mockResolvedValue(null);

    await expect(
      service.create({
        content: 'text',
        articleId: 'missing-article',
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('creates comment for existing article', async () => {
    prisma.article.findUnique.mockResolvedValue({ id: 'a-1' });
    prisma.comment.create.mockResolvedValue({
      id: 'cm-1',
      content: 'text',
      articleId: 'a-1',
      authorId: null,
      createdAt: new Date('2026-01-01T00:00:00Z'),
    });

    const result = await service.create({
      content: 'text',
      articleId: 'a-1',
    });

    expect(result).toEqual({
      id: 'cm-1',
      content: 'text',
      articleId: 'a-1',
      authorId: null,
      createdAt: Date.parse('2026-01-01T00:00:00Z'),
    });
  });

  it('throws NotFoundError on findOne for missing comment', async () => {
    prisma.comment.findUnique.mockResolvedValue(null);

    await expect(service.findOne('missing')).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('deletes comment when it exists', async () => {
    prisma.comment.findUnique.mockResolvedValue({
      id: 'cm-1',
      content: 'text',
      articleId: 'a-1',
      authorId: null,
      createdAt: new Date('2026-01-01T00:00:00Z'),
    });
    prisma.comment.delete.mockResolvedValue({ id: 'cm-1' });

    await service.delete('cm-1');

    expect(prisma.comment.delete).toHaveBeenCalledWith({
      where: { id: 'cm-1' },
    });
  });

  it('returns paginated comments for article', async () => {
    prisma.comment.findMany.mockResolvedValue([
      {
        id: 'cm-1',
        content: 'text',
        articleId: 'a-1',
        authorId: null,
        createdAt: new Date('2026-01-01T00:00:00Z'),
      },
    ]);
    prisma.comment.count.mockResolvedValue(1);

    const result = await service.findByArticle('a-1', {
      page: '1',
      limit: '10',
      sortBy: 'createdAt',
      order: 'desc',
    } as any);

    expect(prisma.comment.findMany).toHaveBeenCalledWith({
      where: { articleId: 'a-1' },
      orderBy: { createdAt: 'desc' },
      skip: 0,
      take: 10,
    });
    expect(result).toEqual({
      data: [
        {
          id: 'cm-1',
          content: 'text',
          articleId: 'a-1',
          authorId: null,
          createdAt: Date.parse('2026-01-01T00:00:00Z'),
        },
      ],
      total: 1,
      page: 1,
      limit: 10,
    });
  });

  it('returns non-paginated comments for article', async () => {
    prisma.comment.findMany.mockResolvedValue([
      {
        id: 'cm-2',
        content: 'another',
        articleId: 'a-1',
        authorId: null,
        createdAt: new Date('2026-01-01T00:00:00Z'),
      },
    ]);

    const result = await service.findByArticle('a-1', {
      sortBy: 'createdAt',
      order: 'asc',
    } as any);

    expect(prisma.comment.findMany).toHaveBeenCalledWith({
      where: { articleId: 'a-1' },
      orderBy: { createdAt: 'asc' },
    });
    expect(Array.isArray(result)).toBe(true);
  });
});
