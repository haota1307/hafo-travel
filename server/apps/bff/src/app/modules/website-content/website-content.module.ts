import { Module } from '@nestjs/common';
import { ClientsModule } from '@nestjs/microservices';

import { GRPC_SERVICES, GrpcProvider } from '@common/configuration/grpc.config';

import { PublicWebsiteContentController } from '@bff/website-content/controllers/public-website-content.controller';
import { WebsiteContentController } from '@bff/website-content/controllers/website-content.controller';

@Module({
  imports: [
    ClientsModule.registerAsync([
      GrpcProvider(GRPC_SERVICES.IDENTITY_SERVICE),
      GrpcProvider(GRPC_SERVICES.BOOKING_SERVICE),
    ]),
  ],
  controllers: [WebsiteContentController, PublicWebsiteContentController],
})
export class WebsiteContentModule {}
