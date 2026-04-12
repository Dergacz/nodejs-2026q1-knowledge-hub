import { Module } from '@nestjs/common';
import { UserModule } from './user/user.module';
import { ArticleModule } from './article/article.module';
import { CategoryModule } from './category/category.module';
import { CommentModule } from './comment/comment.module';
import { HealthModule } from './common/health.module';

@Module({
  imports: [UserModule, ArticleModule, CategoryModule, CommentModule, HealthModule],
})
export class AppModule {}
