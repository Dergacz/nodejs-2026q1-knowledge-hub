import { StatusCodes } from 'http-status-codes';
import { request } from './lib';
import {
  usersRoutes,
  articlesRoutes,
  categoriesRoutes,
  commentsRoutes,
} from './endpoints';
import {
  getTokenAndUserId,
  removeTokenUser,
  shouldAuthorizationBeTested,
} from './utils';

describe('Pagination & Sorting (e2e)', () => {
  const commonHeaders: Record<string, string> = { Accept: 'application/json' };
  let mockUserId: string | undefined;

  beforeAll(async () => {
    if (shouldAuthorizationBeTested) {
      const result = await getTokenAndUserId(request);
      commonHeaders['Authorization'] = result.token;
      mockUserId = result.mockUserId;
    }
  });

  afterAll(async () => {
    if (mockUserId) {
      await removeTokenUser(request, mockUserId, commonHeaders);
    }
    if (commonHeaders['Authorization']) {
      delete commonHeaders['Authorization'];
    }
  });

  describe('Articles - Pagination', () => {
    const createdIds: string[] = [];

    beforeAll(async () => {
      for (let i = 0; i < 5; i++) {
        const res = await request
          .post(articlesRoutes.create)
          .set(commonHeaders)
          .send({
            title: `Pagination Article ${i}`,
            content: `Content ${i}`,
            status: 'draft',
            authorId: null,
            categoryId: null,
            tags: [],
          });
        createdIds.push(res.body.id);
      }
    });

    afterAll(async () => {
      for (const id of createdIds) {
        await request.delete(articlesRoutes.delete(id)).set(commonHeaders);
      }
    });

    it('should return plain array when no pagination params', async () => {
      const response = await request
        .get(articlesRoutes.getAll)
        .set(commonHeaders);

      expect(response.status).toBe(StatusCodes.OK);
      expect(response.body).toBeInstanceOf(Array);
    });

    it('should return paginated result when page and limit are provided', async () => {
      const response = await request
        .get(`${articlesRoutes.getAll}?page=1&limit=2`)
        .set(commonHeaders);

      expect(response.status).toBe(StatusCodes.OK);
      expect(response.body).toHaveProperty('data');
      expect(response.body).toHaveProperty('total');
      expect(response.body).toHaveProperty('page', 1);
      expect(response.body).toHaveProperty('limit', 2);
      expect(response.body.data).toBeInstanceOf(Array);
      expect(response.body.data.length).toBeLessThanOrEqual(2);
      expect(response.body.total).toBeGreaterThanOrEqual(5);
    });

    it('should return second page correctly', async () => {
      const response = await request
        .get(`${articlesRoutes.getAll}?page=2&limit=2`)
        .set(commonHeaders);

      expect(response.status).toBe(StatusCodes.OK);
      expect(response.body.page).toBe(2);
      expect(response.body.limit).toBe(2);
      expect(response.body.data.length).toBeLessThanOrEqual(2);
    });

    it('should return empty data for out-of-range page', async () => {
      const response = await request
        .get(`${articlesRoutes.getAll}?page=100&limit=10`)
        .set(commonHeaders);

      expect(response.status).toBe(StatusCodes.OK);
      expect(response.body.data).toBeInstanceOf(Array);
      expect(response.body.data.length).toBe(0);
      expect(response.body.total).toBeGreaterThanOrEqual(5);
    });
  });

  describe('Articles - Sorting', () => {
    const createdIds: string[] = [];

    beforeAll(async () => {
      const titles = ['Zebra Article', 'Alpha Article', 'Middle Article'];
      for (const title of titles) {
        const res = await request
          .post(articlesRoutes.create)
          .set(commonHeaders)
          .send({
            title,
            content: 'Content',
            status: 'draft',
            authorId: null,
            categoryId: null,
            tags: [],
          });
        createdIds.push(res.body.id);
      }
    });

    afterAll(async () => {
      for (const id of createdIds) {
        await request.delete(articlesRoutes.delete(id)).set(commonHeaders);
      }
    });

    it('should sort articles by title ascending', async () => {
      const response = await request
        .get(`${articlesRoutes.getAll}?sortBy=title&order=asc`)
        .set(commonHeaders);

      expect(response.status).toBe(StatusCodes.OK);
      expect(response.body).toBeInstanceOf(Array);
      const titles = response.body.map((a) => a.title);
      const sorted = [...titles].sort();
      expect(titles).toEqual(sorted);
    });

    it('should sort articles by title descending', async () => {
      const response = await request
        .get(`${articlesRoutes.getAll}?sortBy=title&order=desc`)
        .set(commonHeaders);

      expect(response.status).toBe(StatusCodes.OK);
      const titles = response.body.map((a) => a.title);
      const sorted = [...titles].sort().reverse();
      expect(titles).toEqual(sorted);
    });

    it('should sort articles by createdAt', async () => {
      const response = await request
        .get(`${articlesRoutes.getAll}?sortBy=createdAt&order=asc`)
        .set(commonHeaders);

      expect(response.status).toBe(StatusCodes.OK);
      const timestamps = response.body.map((a) => a.createdAt);
      for (let i = 1; i < timestamps.length; i++) {
        expect(timestamps[i]).toBeGreaterThanOrEqual(timestamps[i - 1]);
      }
    });
  });

  describe('Articles - Pagination + Sorting combined', () => {
    const createdIds: string[] = [];

    beforeAll(async () => {
      for (let i = 0; i < 4; i++) {
        const res = await request
          .post(articlesRoutes.create)
          .set(commonHeaders)
          .send({
            title: `Combined ${String.fromCharCode(68 - i)}`,
            content: 'Content',
            status: 'draft',
            authorId: null,
            categoryId: null,
            tags: [],
          });
        createdIds.push(res.body.id);
      }
    });

    afterAll(async () => {
      for (const id of createdIds) {
        await request.delete(articlesRoutes.delete(id)).set(commonHeaders);
      }
    });

    it('should apply sorting within paginated results', async () => {
      const response = await request
        .get(`${articlesRoutes.getAll}?sortBy=title&order=asc&page=1&limit=2`)
        .set(commonHeaders);

      expect(response.status).toBe(StatusCodes.OK);
      expect(response.body.data.length).toBeLessThanOrEqual(2);
      expect(response.body.page).toBe(1);
      const titles = response.body.data.map((a) => a.title);
      const sorted = [...titles].sort();
      expect(titles).toEqual(sorted);
    });
  });

  describe('Users - Pagination & Sorting', () => {
    const createdIds: string[] = [];

    beforeAll(async () => {
      for (let i = 0; i < 3; i++) {
        const res = await request
          .post(usersRoutes.create)
          .set(commonHeaders)
          .send({ login: `pag_user_${i}`, password: `password_${i}` });
        createdIds.push(res.body.id);
      }
    });

    afterAll(async () => {
      for (const id of createdIds) {
        await request.delete(usersRoutes.delete(id)).set(commonHeaders);
      }
    });

    it('should return paginated users', async () => {
      const response = await request
        .get(`${usersRoutes.getAll}?page=1&limit=2`)
        .set(commonHeaders);

      expect(response.status).toBe(StatusCodes.OK);
      expect(response.body).toHaveProperty('data');
      expect(response.body).toHaveProperty('total');
      expect(response.body.data.length).toBeLessThanOrEqual(2);
      expect(response.body.data[0]).not.toHaveProperty('password');
    });

    it('should sort users by login', async () => {
      const response = await request
        .get(`${usersRoutes.getAll}?sortBy=login&order=asc`)
        .set(commonHeaders);

      expect(response.status).toBe(StatusCodes.OK);
      const logins = response.body.map((u) => u.login);
      const sorted = [...logins].sort();
      expect(logins).toEqual(sorted);
    });
  });

  describe('Categories - Pagination & Sorting', () => {
    const createdIds: string[] = [];

    beforeAll(async () => {
      const names = ['Zebra Cat', 'Alpha Cat', 'Middle Cat'];
      for (const name of names) {
        const res = await request
          .post(categoriesRoutes.create)
          .set(commonHeaders)
          .send({ name, description: 'Test desc' });
        createdIds.push(res.body.id);
      }
    });

    afterAll(async () => {
      for (const id of createdIds) {
        await request.delete(categoriesRoutes.delete(id)).set(commonHeaders);
      }
    });

    it('should return paginated categories', async () => {
      const response = await request
        .get(`${categoriesRoutes.getAll}?page=1&limit=2`)
        .set(commonHeaders);

      expect(response.status).toBe(StatusCodes.OK);
      expect(response.body).toHaveProperty('data');
      expect(response.body).toHaveProperty('total');
      expect(response.body.data.length).toBeLessThanOrEqual(2);
    });

    it('should sort categories by name descending', async () => {
      const response = await request
        .get(`${categoriesRoutes.getAll}?sortBy=name&order=desc`)
        .set(commonHeaders);

      expect(response.status).toBe(StatusCodes.OK);
      const names = response.body.map((c) => c.name);
      const sorted = [...names].sort().reverse();
      expect(names).toEqual(sorted);
    });
  });

  describe('Comments - Pagination', () => {
    let testArticleId: string;
    const createdCommentIds: string[] = [];

    beforeAll(async () => {
      const articleRes = await request
        .post(articlesRoutes.create)
        .set(commonHeaders)
        .send({
          title: 'Comment Pagination Article',
          content: 'Content',
          status: 'draft',
          authorId: null,
          categoryId: null,
          tags: [],
        });
      testArticleId = articleRes.body.id;

      for (let i = 0; i < 3; i++) {
        const res = await request
          .post(commentsRoutes.create)
          .set(commonHeaders)
          .send({
            content: `Comment ${i}`,
            articleId: testArticleId,
            authorId: null,
          });
        createdCommentIds.push(res.body.id);
      }
    });

    afterAll(async () => {
      await request
        .delete(articlesRoutes.delete(testArticleId))
        .set(commonHeaders);
    });

    it('should return paginated comments', async () => {
      const response = await request
        .get(`${commentsRoutes.getByArticle(testArticleId)}&page=1&limit=2`)
        .set(commonHeaders);

      expect(response.status).toBe(StatusCodes.OK);
      expect(response.body).toHaveProperty('data');
      expect(response.body).toHaveProperty('total', 3);
      expect(response.body.data.length).toBe(2);
      expect(response.body.page).toBe(1);
      expect(response.body.limit).toBe(2);
    });
  });
});
