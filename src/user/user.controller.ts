import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UserService } from './user.service';
import { UpdatePasswordDto } from './dto/update-password.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { UserRole } from '../common/enums';
import { JwtPayload } from '../auth/auth.service';

@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get()
  @Roles(UserRole.VIEWER, UserRole.EDITOR, UserRole.ADMIN)
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('sortBy') sortBy?: string,
    @Query('order') order?: string,
  ) {
    return this.userService.findAll({ page, limit, sortBy, order });
  }

  @Get(':id')
  @Roles(UserRole.VIEWER, UserRole.EDITOR, UserRole.ADMIN)
  findOne(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.userService.findOne(id);
  }

  @Post()
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateUserDto) {
    return this.userService.create(dto);
  }

  @Put(':id')
  async update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body()
    body: { role?: unknown; oldPassword?: unknown; newPassword?: unknown },
    @CurrentUser() current: JwtPayload,
  ) {
    if (body?.role !== undefined) {
      if (current.role !== UserRole.ADMIN) {
        throw new ForbiddenException('Only admin can change roles');
      }
      const role = body.role as UserRole;
      if (!Object.values(UserRole).includes(role)) {
        throw new BadRequestException('Invalid role');
      }
      return this.userService.updateRole(id, role);
    }

    if (body?.oldPassword !== undefined || body?.newPassword !== undefined) {
      const isSelf = current.userId === id;
      const isAdmin = current.role === UserRole.ADMIN;
      if (!isSelf && !isAdmin) {
        throw new ForbiddenException('Cannot change other user password');
      }
      const dto = plainToInstance(UpdatePasswordDto, body);
      const errors = await validate(dto);
      if (errors.length) {
        throw new BadRequestException(errors);
      }
      return this.userService.updatePassword(id, dto);
    }

    throw new BadRequestException('Nothing to update');
  }

  @Delete(':id')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  delete(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.userService.delete(id);
  }
}
