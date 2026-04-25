import { Injectable } from '@nestjs/common';
import { Category } from './entities/category.entity';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { PrismaService } from '../prisma/prisma.service';
import { PaginationQuery, PaginatedResult } from '../common/pagination';
import { NotFoundError } from '../common/errors/app.errors';

@Injectable()
export class CategoryService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    query: PaginationQuery,
  ): Promise<Category[] | PaginatedResult<Category>> {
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
        this.prisma.category.findMany({ orderBy, skip, take: limit }),
        this.prisma.category.count(),
      ]);

      return { data, total, page, limit };
    }

    return this.prisma.category.findMany({ orderBy });
  }

  async findOne(id: string): Promise<Category> {
    const category = await this.prisma.category.findUnique({ where: { id } });
    if (!category) {
      throw new NotFoundError(`Category with id ${id} not found`);
    }
    return category;
  }

  async create(dto: CreateCategoryDto): Promise<Category> {
    return this.prisma.category.create({
      data: { name: dto.name, description: dto.description },
    });
  }

  async update(id: string, dto: UpdateCategoryDto): Promise<Category> {
    await this.findOne(id);
    return this.prisma.category.update({
      where: { id },
      data: { name: dto.name, description: dto.description },
    });
  }

  async delete(id: string): Promise<void> {
    await this.findOne(id);
    await this.prisma.category.delete({ where: { id } });
  }
}
