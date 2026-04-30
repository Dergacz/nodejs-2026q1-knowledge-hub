import { StatusCodes } from 'http-status-codes';
import { request } from './lib';
import { aiRoutes } from './endpoints';
import {
  getTokenAndUserId,
  removeTokenUser,
  shouldAuthorizationBeTested,
} from './utils';

const randomUUID = '0a35dd62-e09f-444b-a628-f4e7c6954f57';

describe('AI (e2e)', () => {
  const unauthorizedRequest = request;
  const commonHeaders = { Accept: 'application/json' };
  let mockUserId: string | undefined;

  beforeAll(async () => {
    if (shouldAuthorizationBeTested) {
      const result = await getTokenAndUserId(unauthorizedRequest);
      commonHeaders['Authorization'] = result.token;
      mockUserId = result.mockUserId;
    }
  });

  afterAll(async () => {
    if (mockUserId) {
      await removeTokenUser(unauthorizedRequest, mockUserId, commonHeaders);
    }

    if (commonHeaders['Authorization']) {
      delete commonHeaders['Authorization'];
    }
  });

  describe('POST /ai/articles/:articleId/summarize', () => {
    it('should respond with BAD_REQUEST for invalid articleId', async () => {
      const response = await unauthorizedRequest
        .post(aiRoutes.summarizeArticle('invalid-id'))
        .set(commonHeaders)
        .send({ maxLength: 'medium' });

      expect(response.status).toBe(StatusCodes.BAD_REQUEST);
    });

    it('should respond with NOT_FOUND when article does not exist', async () => {
      const response = await unauthorizedRequest
        .post(aiRoutes.summarizeArticle(randomUUID))
        .set(commonHeaders)
        .send({ maxLength: 'medium' });

      expect(response.status).toBe(StatusCodes.NOT_FOUND);
    });
  });

  describe('POST /ai/articles/:articleId/translate', () => {
    it('should respond with BAD_REQUEST when targetLanguage is missing', async () => {
      const response = await unauthorizedRequest
        .post(aiRoutes.translateArticle(randomUUID))
        .set(commonHeaders)
        .send({ sourceLanguage: 'en' });

      expect(response.status).toBe(StatusCodes.BAD_REQUEST);
    });

    it('should respond with NOT_FOUND when article does not exist', async () => {
      const response = await unauthorizedRequest
        .post(aiRoutes.translateArticle(randomUUID))
        .set(commonHeaders)
        .send({ targetLanguage: 'Spanish' });

      expect(response.status).toBe(StatusCodes.NOT_FOUND);
    });
  });

  describe('POST /ai/articles/:articleId/analyze', () => {
    it('should respond with NOT_FOUND when article does not exist', async () => {
      const response = await unauthorizedRequest
        .post(aiRoutes.analyzeArticle(randomUUID))
        .set(commonHeaders)
        .send({ task: 'review' });

      expect(response.status).toBe(StatusCodes.NOT_FOUND);
    });
  });

  describe('POST /ai/generate', () => {
    it('should respond with BAD_REQUEST when prompt is missing', async () => {
      const response = await unauthorizedRequest
        .post(aiRoutes.generate)
        .set(commonHeaders)
        .send({});

      expect(response.status).toBe(StatusCodes.BAD_REQUEST);
    });

    it('should respond with BAD_REQUEST when sessionId is not a valid UUID', async () => {
      const response = await unauthorizedRequest
        .post(aiRoutes.generate)
        .set(commonHeaders)
        .send({ prompt: 'Hello', sessionId: 'not-a-uuid' });

      expect(response.status).toBe(StatusCodes.BAD_REQUEST);
    });
  });

  describe('GET /ai/usage', () => {
    it('should respond with OK and usage stats for ADMIN', async () => {
      if (!shouldAuthorizationBeTested) {
        return;
      }

      const response = await unauthorizedRequest
        .get(aiRoutes.usage)
        .set(commonHeaders);

      expect(response.status).toBe(StatusCodes.OK);
      expect(response.body).toHaveProperty('totalRequests');
      expect(response.body).toHaveProperty('requestsByEndpoint');
      expect(response.body).toHaveProperty('tokenUsage');
      expect(response.body).toHaveProperty('latency');
      expect(response.body).toHaveProperty('cache');
    });
  });

  describe('POST /ai/articles/:articleId/summarize (rate limit)', () => {
    it('should respond with TOO_MANY_REQUESTS and Retry-After header when limit exceeded', async () => {
      const limit = parseInt(process.env.AI_RATE_LIMIT_RPM || '20', 10);
      const requests = limit + 1;

      let lastResponse: any;
      for (let i = 0; i < requests; i++) {
        lastResponse = await unauthorizedRequest
          .post(aiRoutes.summarizeArticle(randomUUID))
          .set(commonHeaders)
          .send({ maxLength: 'short' });
      }

      expect(lastResponse.status).toBe(StatusCodes.TOO_MANY_REQUESTS);
      expect(lastResponse.headers['retry-after']).toBeDefined();
    });
  });
});
