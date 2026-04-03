import { Injectable, NotFoundException } from '@nestjs/common';
import { Article, ArticleStatus } from './entities/article.entity';
import { CreateArticleDto } from './dto/create-article.dto';

@Injectable()
export class ArticleService {
  private articles: Article[] = [];

  findAll(filters: {
    status?: ArticleStatus;
    categoryId?: string;
    tag?: string;
  }): Article[] {
    let results = this.articles;

    if (filters.status) {
      results = this.articles.filter(
        (article) => article.status === filters.status,
      );
    }

    if (filters.categoryId) {
      results = this.articles.filter(
        (article) => article.categoryId === filters.categoryId,
      );
    }

    if (filters.tag) {
      results = this.articles.filter((article) =>
        article.tags.includes(filters.tag),
      );
    }

    return results;
  }

  findOne(id: string): Article {
    const article = this.articles.find((article) => article.id === id);
    if (!article) {
      throw new NotFoundException(`Article with id ${id} not found`);
    }
    return article;
  }

  create(dto: CreateArticleDto): Article {
    const now = Date.now();
    const article: Article = {
      id: crypto.randomUUID(),
      title: dto.title,
      content: dto.content,
      status: dto.status || 'draft',
      authorId: dto.authorId || null,
      categoryId: dto.categoryId || null,
      tags: dto.tags || [],
      createdAt: now,
      updatedAt: now,
    };
    this.articles.push(article);
    return article;
  }

  update(id: string, dto: CreateArticleDto): Article {
    const article = this.findOne(id);
    article.title = dto.title;
    article.content = dto.content;
    article.status = dto.status || article.status;
    article.authorId = dto.authorId || article.authorId;
    article.categoryId = dto.categoryId || article.categoryId;
    article.tags = dto.tags || article.tags;
    article.updatedAt = Date.now();
    return article;
  }

  delete(id: string): void {
    const index = this.articles.findIndex((article) => article.id === id);
    if (index === -1) {
      throw new NotFoundException(`Article with id ${id} not found`);
    }
    this.articles.splice(index, 1);
  }
}
