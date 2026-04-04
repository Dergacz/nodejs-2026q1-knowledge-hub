import { IsNotEmpty, IsString, IsStrongPassword } from 'class-validator';

export class UpdatePasswordDto {
  @IsStrongPassword()
  @IsString()
  @IsNotEmpty()
  oldPassword: string;

  @IsStrongPassword()
  @IsString()
  @IsNotEmpty()
  newPassword: string;
}
