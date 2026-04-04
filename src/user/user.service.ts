import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { User } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UserRole } from '../common/enums';
import { UpdatePasswordDto } from './dto/update-password.dto';
import { ArticleService } from '../article/article.service';
import { CommentService } from '../comment/comment.service';

type UserResponse = Omit<User, 'password'>;

@Injectable()
export class UserService {
  private users: User[] = [];

  constructor(
    @Inject(forwardRef(() => ArticleService))
    private readonly articleService: ArticleService,
    @Inject(forwardRef(() => CommentService))
    private readonly commentService: CommentService,
  ) {}

  private toResponse(user: User): UserResponse {
    const { id, login, role, createdAt, updatedAt } = user;
    return { id, login, role, createdAt, updatedAt };
  }

  findAll(): UserResponse[] {
    return this.users.map((user) => this.toResponse(user));
  }

  findOne(id: string): UserResponse {
    const user = this.users.find((user) => user.id === id);
    if (!user) {
      throw new NotFoundException(`User with id ${id} not found`);
    }
    return this.toResponse(user);
  }

  create(dto: CreateUserDto): UserResponse {
    const now = Date.now();
    const user: User = {
      id: randomUUID(),
      login: dto.login,
      password: dto.password,
      role: dto.role || UserRole.VIEWER,
      createdAt: now,
      updatedAt: now,
    };
    this.users.push(user);
    return this.toResponse(user);
  }

  updatePassword(id: string, dto: UpdatePasswordDto): UserResponse {
    const user = this.users.find((user) => user.id === id);
    if (!user) {
      throw new NotFoundException(`User with id ${id} not found`);
    }
    if (user.password !== dto.oldPassword) {
      throw new ForbiddenException(`Old password is incorrect`);
    }
    user.password = dto.newPassword;
    user.updatedAt = Date.now();
    return this.toResponse(user);
  }

  delete(id: string): void {
    const index = this.users.findIndex((user) => user.id === id);
    if (index === -1) {
      throw new NotFoundException(`User with id ${id} not found`);
    }

    const userId = this.users[index].id;

    this.articleService.nullifyAuthor(userId);
    this.commentService.deleteByAuthor(userId);

    this.users.splice(index, 1);
  }
}
