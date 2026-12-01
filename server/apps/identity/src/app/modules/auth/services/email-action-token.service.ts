import { createHmac, randomUUID } from 'node:crypto';

import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import type { AuthConfiguration } from '@identity/config/auth.configuration';

export type EmailAction =
  'verify-email' | 'reset-password' | 'verify-google' | 'accept-invitation';

const EMAIL_ACTION_TTL_SECONDS = 1800;

@Injectable()
export class EmailActionTokenService {
  private readonly key: Buffer;

  constructor(
    private readonly jwt: JwtService,
    configuration: ConfigService,
  ) {
    const { RF_TOKEN_KEY } =
      configuration.getOrThrow<AuthConfiguration>('AUTH_CONFIG');
    this.key = createHmac('sha256', RF_TOKEN_KEY)
      .update('identity/email-actions/v1')
      .digest();
  }

  issue(
    action: EmailAction,
    subject: string,
    claims: { version?: string; email?: string; customer?: boolean } = {},
  ) {
    return this.jwt.signAsync(
      { ...claims, version: claims.version ?? '', jti: randomUUID() },
      {
        secret: this.key,
        algorithm: 'HS256',
        audience: action,
        subject,
        expiresIn: EMAIL_ACTION_TTL_SECONDS,
      },
    );
  }

  async read(action: EmailAction, token: string) {
    const claims = await this.jwt
      .verifyAsync<{
        sub: string;
        version: string;
        email?: string;
        customer?: boolean;
      }>(token, {
        secret: this.key,
        algorithms: ['HS256'],
        audience: action,
        maxAge: EMAIL_ACTION_TTL_SECONDS,
      })
      .catch(() => undefined);

    if (
      typeof claims?.sub !== 'string' ||
      !claims.sub ||
      typeof claims.version !== 'string'
    ) {
      throw new BadRequestException('Invalid or expired link');
    }

    return claims;
  }
}
