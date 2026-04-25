export abstract class AppError extends Error {
  abstract readonly statusCode: number;

  constructor(message: string) {
    super(message);
    this.name = this.constructor.name;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class NotFoundError extends AppError {
  readonly statusCode = 404;

  constructor(message = 'Not Found') {
    super(message);
  }
}

export class ValidationError extends AppError {
  readonly statusCode = 400;

  constructor(message = 'Bad Request') {
    super(message);
  }
}

export class UnauthorizedError extends AppError {
  readonly statusCode = 401;

  constructor(message = 'Unauthorized') {
    super(message);
  }
}

export class ForbiddenError extends AppError {
  readonly statusCode = 403;

  constructor(message = 'Forbidden') {
    super(message);
  }
}
