import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { Comment } from './entities/comment.entity';
import { CreateCommentDto } from './dto/create-comment.dto';
import { PrismaService } from '../prisma/prisma.service';
import { PaginationQuery, PaginatedResult } from '../common/pagination';
import { NotFoundError } from '../common/errors/app.errors';

@Injectable()
export class CommentService {
  constructor(private readonly prisma: PrismaService) {}

  private toResponse(comment: {
    id: string;
    content: string;
    articleId: string;
    authorId: string | null;
    createdAt: Date;
  }): Comment {
    return {
      id: comment.id,
      content: comment.content,
      articleId: comment.articleId,
      authorId: comment.authorId,
      createdAt: comment.createdAt.getTime(),
    };
  }

  async findByArticle(
    articleId: string,
    query: PaginationQuery,
  ): Promise<Comment[] | PaginatedResult<Comment>> {
    const where = { articleId };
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
        this.prisma.comment.findMany({ where, orderBy, skip, take: limit }),
        this.prisma.comment.count({ where }),
      ]);

      return { data: data.map((c) => this.toResponse(c)), total, page, limit };
    }

    const comments = await this.prisma.comment.findMany({ where, orderBy });
    return comments.map((c) => this.toResponse(c));
  }

  async findOne(id: string): Promise<Comment> {
    const comment = await this.prisma.comment.findUnique({ where: { id } });
    if (!comment) {
      throw new NotFoundError(`Comment with id ${id} not found`);
    }
    return this.toResponse(comment);
  }

  async create(dto: CreateCommentDto): Promise<Comment> {
    const article = await this.prisma.article.findUnique({
      where: { id: dto.articleId },
    });
    if (!article) {
      throw new UnprocessableEntityException(
        `Article with id ${dto.articleId} not found`,
      );
    }

    const comment = await this.prisma.comment.create({
      data: {
        content: dto.content,
        articleId: dto.articleId,
        authorId: dto.authorId ?? null,
      },
    });
    return this.toResponse(comment);
  }

  async delete(id: string): Promise<void> {
    await this.findOne(id);
    await this.prisma.comment.delete({ where: { id } });
  }
}
