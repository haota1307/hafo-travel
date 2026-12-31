import {
  MiddlewareConsumer,
  Module,
  NestModule,
  RequestMethod,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';

import { AccessTokenModule } from '@common/configuration/access-token.config';
import { ThrottlerProvider } from '@common/configuration/throttler.config';
import { PermissionGuard } from '@common/guards/permissions.guard';
import { UserGuard } from '@common/guards/user.guard';
import { ExceptionInterceptor } from '@common/interceptors/exception.interceptor';
import { HttpResponseInterceptor } from '@common/interceptors/http-response.interceptor';
import { LoggerMiddleware } from '@common/middlewares/logger.middleware';

import { AuditModule } from '@bff/audit/audit.module';
import { AuthModule } from '@bff/auth/auth.module';
import { AssistantModule } from '@bff/assistant/assistant.module';
import { BookingModule } from '@bff/booking/booking.module';
import { CONFIGURATION, TConfiguration } from '@bff/config';
import { InquiryModule } from '@bff/inquiry/inquiry.module';
import { MediaModule } from '@bff/media/media.module';
import { NotificationModule } from '@bff/notification/notification.module';
import { PaymentModule } from '@bff/payment/payment.module';
import { RefundModule } from '@bff/payment/refund.module';
import { RoleModule } from '@bff/role/role.module';
import { SiteSettingsModule } from '@bff/site-settings/site-settings.module';
import { UserModule } from '@bff/user/user.module';
import { WebsiteContentModule } from '@bff/website-content/website-content.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [() => CONFIGURATION] }),
    AccessTokenModule,
    AuditModule,
    AuthModule,
    AssistantModule,
    BookingModule,
    InquiryModule,
    MediaModule,
    NotificationModule,
    RefundModule,
    PaymentModule,
    SiteSettingsModule,
    WebsiteContentModule,
    UserModule,
    RoleModule,
    ThrottlerProvider,
  ],
  controllers: [],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: ExceptionInterceptor },
    { provide: APP_INTERCEPTOR, useClass: HttpResponseInterceptor },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: UserGuard },
    { provide: APP_GUARD, useClass: PermissionGuard },
  ],
})
export class AppModule implements NestModule {
  static CONFIGURATION: TConfiguration = CONFIGURATION;

  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(LoggerMiddleware)
      .forRoutes(
        { path: '', method: RequestMethod.ALL },
        { path: '*path', method: RequestMethod.ALL },
      );
  }
}
