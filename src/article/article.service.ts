import {
  Inject,
  Injectable,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Article } from './entities/article.entity';
import { ArticleStatus } from '../common/enums';
import { CreateArticleDto } from './dto/create-article.dto';
import { UpdateArticleDto } from './dto/update-article.dto';
import { CommentService } from '../comment/comment.service';

@Injectable()
export class ArticleService {
  private articles: Article[] = [];

  constructor(
    @Inject(forwardRef(() => CommentService))
    private readonly commentService: CommentService,
  ) {}

  findAll(filters: {
    status?: string;
    categoryId?: string;
    tag?: string;
  }): Article[] {
    let results = this.articles;

    if (filters.status) {
      results = results.filter((a) => a.status === filters.status);
    }
    if (filters.categoryId) {
      results = results.filter((a) => a.categoryId === filters.categoryId);
    }
    if (filters.tag) {
      results = results.filter((a) => a.tags.includes(filters.tag));
    }

    return results;
  }

  findOne(id: string): Article {
    const article = this.articles.find((a) => a.id === id);
    if (!article) {
      throw new NotFoundException(`Article with id ${id} not found`);
    }
    return article;
  }

  create(dto: CreateArticleDto): Article {
    const now = Date.now();
    const article: Article = {
      id: randomUUID(),
      title: dto.title,
      content: dto.content,
      status: dto.status || ArticleStatus.DRAFT,
      authorId: dto.authorId ?? null,
      categoryId: dto.categoryId ?? null,
      tags: dto.tags || [],
      createdAt: now,
      updatedAt: now,
    };
    this.articles.push(article);
    return article;
  }

  update(id: string, dto: UpdateArticleDto): Article {
    const article = this.findOne(id);

    if (dto.title !== undefined) article.title = dto.title;
    if (dto.content !== undefined) article.content = dto.content;
    if (dto.status !== undefined) article.status = dto.status;
    if (dto.authorId !== undefined) article.authorId = dto.authorId ?? null;
    if (dto.categoryId !== undefined)
      article.categoryId = dto.categoryId ?? null;
    if (dto.tags !== undefined) article.tags = dto.tags;

    article.updatedAt = Date.now();
    return article;
  }

  delete(id: string): void {
    const index = this.articles.findIndex((a) => a.id === id);
    if (index === -1) {
      throw new NotFoundException(`Article with id ${id} not found`);
    }
    this.commentService.deleteByArticle(id);
    this.articles.splice(index, 1);
  }

  nullifyAuthor(userId: string): void {
    this.articles.forEach((article) => {
      if (article.authorId === userId) {
        article.authorId = null;
      }
    });
  }

  nullifyCategory(categoryId: string): void {
    this.articles.forEach((article) => {
      if (article.categoryId === categoryId) {
        article.categoryId = null;
      }
    });
  }

  exists(id: string): boolean {
    return this.articles.some((a) => a.id === id);
  }
}
