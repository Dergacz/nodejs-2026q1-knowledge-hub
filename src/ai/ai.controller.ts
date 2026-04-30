import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../common/enums';
import { AiService } from './ai.service';
import { SummarizeArticleDto } from './dto/summarize-article.dto';
import { TranslateArticleDto } from './dto/translate-article.dto';
import { AnalyzeArticleDto } from './dto/analyze-article.dto';
import { GenerateDto } from './dto/generate.dto';
import { AiRateLimitGuard } from './ai-rate-limit.guard';
import { AiUsageService } from './ai-usage.service';
import { AiCacheService } from './ai-cache.service';

@Controller('ai')
@UseGuards(AiRateLimitGuard)
export class AiController {
  constructor(
    private readonly aiService: AiService,
    private readonly usageService: AiUsageService,
    private readonly cacheService: AiCacheService,
  ) {}

  @Post('articles/:articleId/summarize')
  @Roles(UserRole.VIEWER, UserRole.EDITOR, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  summarizeArticle(
    @Param('articleId', new ParseUUIDPipe()) articleId: string,
    @Body() dto: SummarizeArticleDto,
  ) {
    return this.aiService.summarizeArticle(articleId, dto);
  }

  @Post('articles/:articleId/translate')
  @Roles(UserRole.VIEWER, UserRole.EDITOR, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  translateArticle(
    @Param('articleId', new ParseUUIDPipe()) articleId: string,
    @Body() dto: TranslateArticleDto,
  ) {
    return this.aiService.translateArticle(articleId, dto);
  }

  @Post('articles/:articleId/analyze')
  @Roles(UserRole.VIEWER, UserRole.EDITOR, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  analyzeArticle(
    @Param('articleId', new ParseUUIDPipe()) articleId: string,
    @Body() dto: AnalyzeArticleDto,
  ) {
    return this.aiService.analyzeArticle(articleId, dto);
  }

  @Post('generate')
  @Roles(UserRole.VIEWER, UserRole.EDITOR, UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  generate(@Body() dto: GenerateDto) {
    return this.aiService.generate(dto);
  }

  @Get('usage')
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  getUsage() {
    return {
      ...this.usageService.getSnapshot(),
      cache: this.cacheService.getStats(),
    };
  }
}
