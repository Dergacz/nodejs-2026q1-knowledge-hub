import {
  IsString,
  IsNotEmpty,
  IsStrongPassword,
  IsEnum,
} from 'class-validator';
import { UserRole } from 'src/common/enums';

export class CreateUserDto {
  @IsString()
  @IsNotEmpty()
  login: string;

  @IsStrongPassword()
  @IsString()
  @IsNotEmpty()
  password: string;

  @IsEnum(UserRole)
  role: UserRole;
}
