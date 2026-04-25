import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { User } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UserRole } from '../common/enums';
import { UpdatePasswordDto } from './dto/update-password.dto';
import { PrismaService } from '../prisma/prisma.service';
import { PaginationQuery, PaginatedResult } from '../common/pagination';
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../common/errors/app.errors';

type UserResponse = Omit<User, 'password'>;

@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  private get saltRounds(): number {
    return parseInt(process.env.CRYPT_SALT || '10', 10);
  }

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
      throw new NotFoundError(`User with id ${id} not found`);
    }
    return this.toResponse(user);
  }

  async findByLoginWithPassword(login: string) {
    return this.prisma.user.findUnique({ where: { login } });
  }

  async create(dto: CreateUserDto): Promise<UserResponse> {
    const passwordHash = await bcrypt.hash(dto.password, this.saltRounds);

    const usersCount = await this.prisma.user.count();
    const effectiveRole =
      usersCount === 0 ? UserRole.ADMIN : dto.role || UserRole.VIEWER;

    try {
      const user = await this.prisma.user.create({
        data: {
          login: dto.login,
          password: passwordHash,
          role: effectiveRole as any,
        },
      });
      return this.toResponse(user);
    } catch (e: any) {
      if (e?.code === 'P2002') {
        throw new ValidationError('Login is already taken');
      }
      throw e;
    }
  }

  async updatePassword(
    id: string,
    dto: UpdatePasswordDto,
  ): Promise<UserResponse> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundError(`User with id ${id} not found`);
    }
    const match = await bcrypt.compare(dto.oldPassword, user.password);
    if (!match) {
      throw new ForbiddenError(`Old password is incorrect`);
    }
    const newHash = await bcrypt.hash(dto.newPassword, this.saltRounds);
    const updated = await this.prisma.user.update({
      where: { id },
      data: { password: newHash },
    });
    return this.toResponse(updated);
  }

  async updateRole(id: string, role: UserRole): Promise<UserResponse> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundError(`User with id ${id} not found`);
    }
    const updated = await this.prisma.user.update({
      where: { id },
      data: { role: role as any },
    });
    return this.toResponse(updated);
  }

  async delete(id: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundError(`User with id ${id} not found`);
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
