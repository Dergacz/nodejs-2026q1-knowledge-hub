import 'dotenv/config';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  const admin = await prisma.user.upsert({
    where: { login: 'admin' },
    update: {},
    create: {
      login: 'admin',
      password: 'admin123',
      role: 'admin',
    },
  });

  const editor = await prisma.user.upsert({
    where: { login: 'editor' },
    update: {},
    create: {
      login: 'editor',
      password: 'editor123',
      role: 'editor',
    },
  });

  const techCategory = await prisma.category.create({
    data: { name: 'Technology', description: 'Articles about technology' },
  });

  const scienceCategory = await prisma.category.create({
    data: { name: 'Science', description: 'Articles about science' },
  });

  const lifestyleCategory = await prisma.category.create({
    data: { name: 'Lifestyle', description: 'Articles about lifestyle' },
  });

  const article1 = await prisma.article.create({
    data: {
      title: 'Introduction to TypeScript',
      content: 'TypeScript is a typed superset of JavaScript.',
      status: 'published',
      authorId: admin.id,
      categoryId: techCategory.id,
      tags: {
        connectOrCreate: [
          { where: { name: 'typescript' }, create: { name: 'typescript' } },
          { where: { name: 'javascript' }, create: { name: 'javascript' } },
          { where: { name: 'programming' }, create: { name: 'programming' } },
        ],
      },
    },
  });

  const article2 = await prisma.article.create({
    data: {
      title: 'Getting Started with NestJS',
      content: 'NestJS is a framework for building server-side applications.',
      status: 'published',
      authorId: editor.id,
      categoryId: techCategory.id,
      tags: {
        connectOrCreate: [
          { where: { name: 'nestjs' }, create: { name: 'nestjs' } },
          { where: { name: 'typescript' }, create: { name: 'typescript' } },
        ],
      },
    },
  });

  const article3 = await prisma.article.create({
    data: {
      title: 'Quantum Computing Basics',
      content: 'Quantum computing uses quantum mechanical phenomena.',
      status: 'draft',
      authorId: admin.id,
      categoryId: scienceCategory.id,
      tags: {
        connectOrCreate: [
          { where: { name: 'science' }, create: { name: 'science' } },
        ],
      },
    },
  });

  const article4 = await prisma.article.create({
    data: {
      title: 'Healthy Living Tips',
      content: 'Tips for maintaining a healthy lifestyle.',
      status: 'published',
      authorId: editor.id,
      categoryId: lifestyleCategory.id,
      tags: {
        connectOrCreate: [
          { where: { name: 'programming' }, create: { name: 'programming' } },
        ],
      },
    },
  });

  const article5 = await prisma.article.create({
    data: {
      title: 'Archived Research Notes',
      content: 'Old research notes that are no longer relevant.',
      status: 'archived',
      authorId: admin.id,
      categoryId: scienceCategory.id,
      tags: {
        connectOrCreate: [
          { where: { name: 'science' }, create: { name: 'science' } },
          { where: { name: 'nestjs' }, create: { name: 'nestjs' } },
        ],
      },
    },
  });

  await prisma.comment.create({
    data: {
      content: 'Great introduction to TypeScript!',
      articleId: article1.id,
      authorId: editor.id,
    },
  });

  await prisma.comment.create({
    data: {
      content: 'Very helpful NestJS guide.',
      articleId: article2.id,
      authorId: admin.id,
    },
  });

  await prisma.comment.create({
    data: {
      content: 'Interesting topic on quantum computing.',
      articleId: article3.id,
      authorId: editor.id,
    },
  });

  console.log('Seed completed successfully');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
