import { randomBytes, randomUUID } from 'node:crypto';

import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import {
  ACCESS_TOKEN_AUDIENCE,
  ACCESS_TOKEN_MAX_AGE_SECONDS,
  ACCESS_TOKEN_USE,
} from '@common/constants/access-token.constants';
import { PermissionGuard } from '@common/guards/permissions.guard';
import { UserGuard } from '@common/guards/user.guard';
import { ExceptionInterceptor } from '@common/interceptors/exception.interceptor';
import { HttpResponseInterceptor } from '@common/interceptors/http-response.interceptor';

import {
  PaymentModule,
  registerPaymentWebhookParser,
} from '@bff/payment/payment.module';
import type { PaymentFixture } from '@payment/test/payment-fixture';

export class PaymentHttpFixture {
  private app: INestApplication;
  base: string;

  async start(payment: PaymentFixture) {
    const module = await Test.createTestingModule({
      imports: [PaymentModule, JwtModule.register({ secret: randomUUID() })],
      providers: [
        { provide: APP_GUARD, useClass: UserGuard },
        { provide: APP_GUARD, useClass: PermissionGuard },
      ],
    })
      .overrideProvider(GRPC_SERVICES.PAYMENT_SERVICE)
      .useValue(payment.client)
      .compile();

    this.app = module.createNestApplication({ logger: false });
    this.app.setGlobalPrefix('api');
    registerPaymentWebhookParser(this.app, 'api');
    this.app.useGlobalPipes(new ValidationPipe({ transform: true }));
    this.app.useGlobalInterceptors(
      new ExceptionInterceptor(),
      new HttpResponseInterceptor(),
    );
    await this.app.listen(0, '127.0.0.1');

    this.base = (await this.app.getUrl()) + '/api';
  }

  readerToken() {
    return this.token([
      'UI:dashboard/payments',
      'UI:dashboard/transactions',
      'payment.read',
    ]);
  }

  transactionToken(permission: string, userId?: string) {
    return this.token(
      [
        'UI:dashboard/transactions',
        'payment.read',
        'UI:dashboard/payments',
        permission,
      ],
      userId,
    );
  }

  token(permissions: string[], userId = randomBytes(12).toString('hex')) {
    return this.app.get(JwtService).sign(
      {
        sub: userId,
        profileId: randomBytes(12).toString('hex'),
        roleId: randomBytes(12).toString('hex'),
        roleName: 'Staff',
        permissions,
        tokenUse: ACCESS_TOKEN_USE,
      },
      {
        audience: ACCESS_TOKEN_AUDIENCE,
        expiresIn: ACCESS_TOKEN_MAX_AGE_SECONDS,
      },
    );
  }

  async close() {
    await this.app?.close();
  }
}
