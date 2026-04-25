import { Injectable } from '@nestjs/common';
import { Article } from './entities/article.entity';
import { ArticleStatus } from '../common/enums';
import { CreateArticleDto } from './dto/create-article.dto';
import { UpdateArticleDto } from './dto/update-article.dto';
import { PrismaService } from '../prisma/prisma.service';
import { PaginationQuery, PaginatedResult } from '../common/pagination';
import { Prisma } from '../../generated/prisma/client';
import { NotFoundError, ValidationError } from '../common/errors/app.errors';

const articleInclude = { tags: { select: { name: true } } } as const;

@Injectable()
export class ArticleService {
  constructor(private readonly prisma: PrismaService) {}

  private validateStatusTransition(
    currentStatus: ArticleStatus,
    nextStatus: ArticleStatus,
  ): void {
    if (currentStatus === nextStatus) {
      return;
    }

    const allowedTransitions: Record<ArticleStatus, ArticleStatus[]> = {
      [ArticleStatus.DRAFT]: [ArticleStatus.PUBLISHED],
      [ArticleStatus.PUBLISHED]: [ArticleStatus.ARCHIVED],
      [ArticleStatus.ARCHIVED]: [],
    };

    if (!allowedTransitions[currentStatus]?.includes(nextStatus)) {
      throw new ValidationError(
        `Invalid status transition: ${currentStatus} -> ${nextStatus}`,
      );
    }
  }

  private toResponse(article: {
    id: string;
    title: string;
    content: string;
    status: string;
    authorId: string | null;
    categoryId: string | null;
    createdAt: Date;
    updatedAt: Date;
    tags?: { name: string }[];
  }): Article {
    return {
      id: article.id,
      title: article.title,
      content: article.content,
      status: article.status as ArticleStatus,
      authorId: article.authorId,
      categoryId: article.categoryId,
      tags: article.tags?.map((t) => t.name) ?? [],
      createdAt: article.createdAt.getTime(),
      updatedAt: article.updatedAt.getTime(),
    };
  }

  async findAll(
    filters: { status?: string; categoryId?: string; tag?: string },
    query: PaginationQuery,
  ): Promise<Article[] | PaginatedResult<Article>> {
    const where: Prisma.ArticleWhereInput = {};
    if (filters.status) where.status = filters.status as any;
    if (filters.categoryId) where.categoryId = filters.categoryId;
    if (filters.tag) where.tags = { some: { name: filters.tag } };

    const orderBy = query.sortBy
      ? {
          [query.sortBy]:
            query.order?.toLowerCase() === 'desc' ? 'desc' : 'asc',
        }
      : undefined;

    if (query.page !== undefined || query.limit !== undefined) {
      const page = Math.max(1, parseInt(query.page, 10) || 1);
      const limit = Math.max(1, parseInt(query.limit, 10) || 10);
      const skip = (page - 1) * limit;

      const [data, total] = await Promise.all([
        this.prisma.article.findMany({
          where,
          orderBy,
          skip,
          take: limit,
          include: articleInclude,
        }),
        this.prisma.article.count({ where }),
      ]);

      return {
        data: data.map((a) => this.toResponse(a)),
        total,
        page,
        limit,
      };
    }

    const articles = await this.prisma.article.findMany({
      where,
      orderBy,
      include: articleInclude,
    });
    return articles.map((a) => this.toResponse(a));
  }

  async findOne(id: string): Promise<Article> {
    const article = await this.prisma.article.findUnique({
      where: { id },
      include: articleInclude,
    });
    if (!article) {
      throw new NotFoundError(`Article with id ${id} not found`);
    }
    return this.toResponse(article);
  }

  async create(dto: CreateArticleDto): Promise<Article> {
    const article = await this.prisma.article.create({
      data: {
        title: dto.title,
        content: dto.content,
        status: (dto.status || ArticleStatus.DRAFT) as any,
        authorId: dto.authorId ?? null,
        categoryId: dto.categoryId ?? null,
        tags:
          dto.tags && dto.tags.length > 0
            ? {
                connectOrCreate: dto.tags.map((name) => ({
                  where: { name },
                  create: { name },
                })),
              }
            : undefined,
      },
      include: articleInclude,
    });
    return this.toResponse(article);
  }

  async update(id: string, dto: UpdateArticleDto): Promise<Article> {
    const existing = await this.prisma.article.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundError(`Article with id ${id} not found`);
    }

    if (dto.status !== undefined) {
      this.validateStatusTransition(
        existing.status as ArticleStatus,
        dto.status as ArticleStatus,
      );
    }

    const data: Prisma.ArticleUpdateInput = {};
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.content !== undefined) data.content = dto.content;
    if (dto.status !== undefined) data.status = dto.status as any;
    if (dto.authorId !== undefined)
      data.author = dto.authorId
        ? { connect: { id: dto.authorId } }
        : { disconnect: true };
    if (dto.categoryId !== undefined)
      data.category = dto.categoryId
        ? { connect: { id: dto.categoryId } }
        : { disconnect: true };
    if (dto.tags !== undefined) {
      data.tags = {
        set: [],
        connectOrCreate: dto.tags.map((name) => ({
          where: { name },
          create: { name },
        })),
      };
    }

    const article = await this.prisma.article.update({
      where: { id },
      data,
      include: articleInclude,
    });
    return this.toResponse(article);
  }

  async delete(id: string): Promise<void> {
    const article = await this.prisma.article.findUnique({ where: { id } });
    if (!article) {
      throw new NotFoundError(`Article with id ${id} not found`);
    }
    await this.prisma.article.delete({ where: { id } });
  }
}
