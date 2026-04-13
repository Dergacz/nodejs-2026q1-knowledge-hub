import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { User } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UserRole } from '../common/enums';
import { UpdatePasswordDto } from './dto/update-password.dto';
import { PrismaService } from '../prisma/prisma.service';
import { PaginationQuery, PaginatedResult } from '../common/pagination';

type UserResponse = Omit<User, 'password'>;

@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  private toResponse(user: {
    id: string;
    login: string;
    role: string;
    createdAt: Date;
    updatedAt: Date;
  }): UserResponse {
    return {
      id: user.id,
      login: user.login,
      role: user.role as UserRole,
      createdAt: user.createdAt.getTime(),
      updatedAt: user.updatedAt.getTime(),
    };
  }

  async findAll(
    query: PaginationQuery,
  ): Promise<UserResponse[] | PaginatedResult<UserResponse>> {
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
        this.prisma.user.findMany({ orderBy, skip, take: limit }),
        this.prisma.user.count(),
      ]);

      return {
        data: data.map((u) => this.toResponse(u)),
        total,
        page,
        limit,
      };
    }

    const users = await this.prisma.user.findMany({ orderBy });
    return users.map((u) => this.toResponse(u));
  }

  async findOne(id: string): Promise<UserResponse> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException(`User with id ${id} not found`);
    }
    return this.toResponse(user);
  }

  async create(dto: CreateUserDto): Promise<UserResponse> {
    const user = await this.prisma.user.create({
      data: {
        login: dto.login,
        password: dto.password,
        role: (dto.role || UserRole.VIEWER) as any,
      },
    });
    return this.toResponse(user);
  }

  async updatePassword(
    id: string,
    dto: UpdatePasswordDto,
  ): Promise<UserResponse> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException(`User with id ${id} not found`);
    }
    if (user.password !== dto.oldPassword) {
      throw new ForbiddenException(`Old password is incorrect`);
    }
    const updated = await this.prisma.user.update({
      where: { id },
      data: { password: dto.newPassword },
    });
    return this.toResponse(updated);
  }

  async delete(id: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException(`User with id ${id} not found`);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.article.updateMany({
        where: { authorId: id },
        data: { authorId: null },
      });

      await tx.comment.deleteMany({
        where: { authorId: id },
      });

      await tx.user.delete({ where: { id } });
    });
  }
}
