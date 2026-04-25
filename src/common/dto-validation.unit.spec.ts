import { validate, validateOrReject } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CreateArticleDto } from '../article/dto/create-article.dto';
import { LoginDto } from '../auth/dto/login.dto';
import { SignupDto } from '../auth/dto/signup.dto';
import { CreateCategoryDto } from '../category/dto/create-category.dto';
import { UpdateCategoryDto } from '../category/dto/update-category.dto';
import { CreateCommentDto } from '../comment/dto/create-comment.dto';
import { ArticleStatus, UserRole } from './enums';
import { CreateUserDto } from '../user/dto/create-user.dto';
import { UpdatePasswordDto } from '../user/dto/update-password.dto';
import { UpdateArticleDto } from '../article/dto/update-article.dto';

describe('DTO validation', () => {
  it('fails when required fields are missing', async () => {
    const signup = new SignupDto();

    const errors = await validate(signup);

    expect(errors.length).toBeGreaterThan(0);
    const fields = errors.map((e) => e.property);
    expect(fields).toContain('login');
    expect(fields).toContain('password');
  });

  it('fails for invalid enum values', async () => {
    const userDto = new CreateUserDto();
    userDto.login = 'john';
    userDto.password = 'pwd';
    userDto.role = 'unknown' as UserRole;

    const articleDto = new CreateArticleDto();
    articleDto.title = 'T';
    articleDto.content = 'C';
    articleDto.status = 'invalid' as ArticleStatus;

    const userErrors = await validate(userDto);
    const articleErrors = await validate(articleDto);

    expect(userErrors.some((e) => e.property === 'role')).toBe(true);
    expect(articleErrors.some((e) => e.property === 'status')).toBe(true);
  });

  it('fails for malformed uuid in comment dto', async () => {
    const dto = new CreateCommentDto();
    dto.content = 'text';
    dto.articleId = 'bad-id';

    const errors = await validate(dto);

    expect(errors.some((e) => e.property === 'articleId')).toBe(true);
  });

  it('passes for valid payloads', async () => {
    const signup = new SignupDto();
    signup.login = 'john';
    signup.password = 'pwd';

    const login = new LoginDto();
    login.login = 'john';
    login.password = 'pwd';

    const category = new CreateCategoryDto();
    category.name = 'Backend';
    category.description = 'All backend posts';

    const article = new CreateArticleDto();
    article.title = 'Nest';
    article.content = 'Vitest';
    article.status = ArticleStatus.DRAFT;
    article.tags = ['nestjs'];

    const comment = new CreateCommentDto();
    comment.content = 'great';
    comment.articleId = '550e8400-e29b-41d4-a716-446655440000';

    const updatePassword = new UpdatePasswordDto();
    updatePassword.oldPassword = 'old';
    updatePassword.newPassword = 'new';

    const updateCategory = new UpdateCategoryDto();
    updateCategory.name = 'Updated';
    updateCategory.description = 'Updated desc';

    const updateArticle = new UpdateArticleDto();
    updateArticle.status = ArticleStatus.PUBLISHED;

    await expect(validateOrReject(signup)).resolves.toBeUndefined();
    await expect(validateOrReject(login)).resolves.toBeUndefined();
    await expect(validateOrReject(category)).resolves.toBeUndefined();
    await expect(validateOrReject(article)).resolves.toBeUndefined();
    await expect(validateOrReject(comment)).resolves.toBeUndefined();
    await expect(validateOrReject(updatePassword)).resolves.toBeUndefined();
    await expect(validateOrReject(updateCategory)).resolves.toBeUndefined();
    await expect(validateOrReject(updateArticle)).resolves.toBeUndefined();
  });

  it('fails update password dto when required fields are missing', async () => {
    const dto = new UpdatePasswordDto();

    const errors = await validate(dto);

    expect(errors.some((e) => e.property === 'oldPassword')).toBe(true);
    expect(errors.some((e) => e.property === 'newPassword')).toBe(true);
  });
});
