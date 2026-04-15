import { ForbiddenException, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { UserService } from '../user/user.service';
import { PrismaService } from '../prisma/prisma.service';
import { SignupDto } from './dto/signup.dto';
import { LoginDto } from './dto/login.dto';

export interface JwtPayload {
  userId: string;
  login: string;
  role: string;
}

interface RefreshPayload extends JwtPayload {
  jti: string;
  exp: number;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly userService: UserService,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async signup(dto: SignupDto) {
    return this.userService.create({
      login: dto.login,
      password: dto.password,
    });
  }

  async login(dto: LoginDto) {
    const user = await this.userService.findByLoginWithPassword(dto.login);
    if (!user) {
      throw new ForbiddenException('Authentication failed');
    }
    const match = await bcrypt.compare(dto.password, user.password);
    if (!match) {
      throw new ForbiddenException('Authentication failed');
    }
    return this.issueTokens({
      userId: user.id,
      login: user.login,
      role: user.role,
    });
  }

  async refresh(refreshToken: string) {
    let payload: RefreshPayload;
    try {
      payload = this.jwt.verify<RefreshPayload>(refreshToken, {
        secret: process.env.JWT_SECRET_REFRESH_KEY,
      });
    } catch {
      throw new ForbiddenException('Invalid or expired refresh token');
    }

    if (!payload.jti) {
      throw new ForbiddenException('Refresh token is missing jti');
    }

    const stored = await this.prisma.refreshToken.findUnique({
      where: { jti: payload.jti },
    });
    if (!stored) {
      throw new ForbiddenException('Refresh token is no longer valid');
    }

    await this.prisma.refreshToken.delete({ where: { jti: payload.jti } });

    return this.issueTokens({
      userId: payload.userId,
      login: payload.login,
      role: payload.role,
    });
  }

  async logout(refreshToken: string): Promise<void> {
    try {
      const payload = this.jwt.verify<RefreshPayload>(refreshToken, {
        secret: process.env.JWT_SECRET_REFRESH_KEY,
      });
      if (payload.jti) {
        await this.prisma.refreshToken.deleteMany({
          where: { jti: payload.jti },
        });
      }
    } catch {
      // idempotent logout: silently ignore invalid/expired tokens
    }
  }

  private async issueTokens(payload: JwtPayload) {
    const accessToken = this.jwt.sign(payload, {
      secret: process.env.JWT_SECRET_KEY,
      expiresIn: process.env.TOKEN_EXPIRE_TIME || '15m',
    });

    const jti = randomUUID();
    const refreshToken = this.jwt.sign(payload, {
      secret: process.env.JWT_SECRET_REFRESH_KEY,
      expiresIn: process.env.TOKEN_REFRESH_EXPIRE_TIME || '7d',
      jwtid: jti,
    });

    const decoded = this.jwt.decode(refreshToken) as { exp?: number } | null;
    const expiresAt = decoded?.exp
      ? new Date(decoded.exp * 1000)
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await this.prisma.refreshToken.create({
      data: { jti, userId: payload.userId, expiresAt },
    });

    return { accessToken, refreshToken };
  }
}
