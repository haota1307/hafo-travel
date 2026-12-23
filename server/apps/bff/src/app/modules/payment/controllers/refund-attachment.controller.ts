import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  NotFoundException,
  type OnModuleInit,
  Param,
  ParseUUIDPipe,
  PayloadTooLargeException,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { firstValueFrom } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import {
  REFUND_ATTACHMENT_MAX_BYTES,
  REFUND_ATTACHMENT_MIME_TYPES,
} from '@common/constants/refund-attachment.constants';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ProcessId } from '@common/decorators/process-id.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import {
  AppendRefundAttachmentsDto,
  RefundAttachmentUploadIdDto,
  UploadRefundAttachmentDto,
} from '@common/interfaces/gateway/payment/refund-request.dto';
import {
  BOOKING_SERVICE_NAME,
  type BookingServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  MEDIA_SERVICE_NAME,
  type MediaServiceClient,
} from '@common/interfaces/grpc/media/v1/media';
import {
  PAYMENT_SERVICE_NAME,
  type PaymentServiceClient,
} from '@common/interfaces/grpc/payment/v1/payment';
import {
  requestGrpc,
  requestGrpcReadData,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

import {
  bookingPaymentRead,
  refundRead,
} from '@bff/payment/controllers/refund.controller';

const refundCreate = [...refundRead, PERMISSION.REFUND_CREATE];

function attachmentName(request: Request) {
  try {
    return decodeURIComponent(request.get('X-Filename') ?? '');
  } catch {
    throw new BadRequestException('Invalid attachment name');
  }
}

async function readContent(request: Request) {
  if (Number(request.get('Content-Length')) > REFUND_ATTACHMENT_MAX_BYTES) {
    throw new PayloadTooLargeException('Refund attachment exceeds 10 MB');
  }

  const chunks: Buffer[] = [];
  let bytes = 0;

  for await (const chunk of request.iterator({
    destroyOnReturn: false,
  }) as AsyncIterable<Buffer>) {
    bytes += chunk.length;

    if (bytes > REFUND_ATTACHMENT_MAX_BYTES) {
      throw new PayloadTooLargeException('Refund attachment exceeds 10 MB');
    }

    chunks.push(chunk);
  }

  return Buffer.concat(chunks, bytes);
}

async function readUpload(request: Request) {
  const mimeType = request.get('Content-Type') ?? '';
  const name = attachmentName(request);

  if (
    !name ||
    !REFUND_ATTACHMENT_MIME_TYPES.some((type) => type === mimeType)
  ) {
    throw new BadRequestException('Invalid refund attachment');
  }

  return { name, mimeType, content: await readContent(request) };
}

@ApiTags('Refunds')
@Authorization({ secured: true })
@Controller('payments/refunds')
export class RefundAttachmentController implements OnModuleInit {
  private bookings: BookingServiceClient;
  private payments: PaymentServiceClient;
  private media: MediaServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE)
    private readonly bookingClient: ClientGrpc,
    @Inject(GRPC_SERVICES.PAYMENT_SERVICE)
    private readonly paymentClient: ClientGrpc,
    @Inject(GRPC_SERVICES.MEDIA_SERVICE)
    private readonly mediaClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.bookings =
      this.bookingClient.getService<BookingServiceClient>(BOOKING_SERVICE_NAME);
    this.payments =
      this.paymentClient.getService<PaymentServiceClient>(PAYMENT_SERVICE_NAME);
    this.media =
      this.mediaClient.getService<MediaServiceClient>(MEDIA_SERVICE_NAME);
  }

  @Post('attachments')
  @Permissions([...bookingPaymentRead, PERMISSION.REFUND_CREATE])
  @Header('Cache-Control', 'no-store')
  async upload(
    @Query() { bookingId, uploadId }: UploadRefundAttachmentDto,
    @Req() request: Request,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    const file = await readUpload(request);

    await firstValueFrom(
      requestGrpc(
        this.bookings.getBooking,
        { id: bookingId, locale: 'vi' },
        { processId },
      ),
    );

    return this.store(bookingId, uploadId, file, actor.userId, processId);
  }

  @Post(':refundId/attachments/upload')
  @Permissions(refundCreate)
  @Header('Cache-Control', 'no-store')
  async uploadForRefund(
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @Query() { uploadId }: RefundAttachmentUploadIdDto,
    @Req() request: Request,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    const refund = await firstValueFrom(
      requestGrpc(this.payments.getRefund, { refundId }, { processId }),
    );

    if (refund.voidedAt) {
      throw new ConflictException('REFUND_ALREADY_VOIDED');
    }

    const file = await readUpload(request);

    return this.store(
      refund.bookingId,
      uploadId,
      file,
      actor.userId,
      processId,
      refund.refundId,
    );
  }

  @Post(':refundId/attachments')
  @HttpCode(200)
  @Permissions(refundCreate)
  append(
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @Body() { attachmentIds }: AppendRefundAttachmentsDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.payments.appendRefundAttachments,
      { refundId, attachmentIds, actorUserId: actor.userId },
      { processId },
    );
  }

  @Delete(':refundId/attachments/:mediaId')
  @Permissions(refundCreate)
  remove(
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @Param('mediaId', ParseUUIDPipe) mediaId: string,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.payments.removeRefundAttachment,
      { refundId, mediaId, actorUserId: actor.userId },
      { processId },
    );
  }

  private store(
    bookingId: string,
    uploadId: string,
    file: Awaited<ReturnType<typeof readUpload>>,
    actorUserId: string,
    processId: string,
    refundId?: string,
  ) {
    return firstValueFrom(
      requestGrpc(
        this.media.storeRefundAttachment,
        {
          bookingId,
          uploadId,
          refundId,
          actorUserId,
          ...file,
        },
        { processId },
      ),
    );
  }

  @Get(':refundId/attachments/:mediaId')
  @Permissions(refundRead)
  view(
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @Param('mediaId', ParseUUIDPipe) mediaId: string,
    @Query('download') download: string | undefined,
    @ReadGrpcContext() context: GrpcReadContext,
    @Res() response: Response,
  ) {
    return this.send(refundId, mediaId, download, context, response);
  }

  @Get('booking/:bookingId/:refundId/attachments/:mediaId')
  @Permissions([...bookingPaymentRead, ...refundRead])
  viewFromBooking(
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @Param('refundId', ParseUUIDPipe) refundId: string,
    @Param('mediaId', ParseUUIDPipe) mediaId: string,
    @Query('download') download: string | undefined,
    @ReadGrpcContext() context: GrpcReadContext,
    @Res() response: Response,
  ) {
    return this.send(refundId, mediaId, download, context, response, bookingId);
  }

  private async send(
    refundId: string,
    mediaId: string,
    download: string | undefined,
    context: GrpcReadContext,
    response: Response,
    bookingId?: string,
  ) {
    const refund = await requestGrpcReadData(
      this.payments.getRefund,
      { refundId },
      context,
    );
    const attachment = refund.attachments?.find(
      (file) => file.mediaId === mediaId.toLowerCase(),
    );

    if (
      !attachment ||
      (bookingId && refund.bookingId !== bookingId.toLowerCase())
    ) {
      throw new NotFoundException('Refund attachment not found');
    }

    const { content } = await requestGrpcReadData(
      this.media.readRefundAttachment,
      { mediaId },
      context,
    );
    const name = encodeURIComponent(attachment.name).replace(
      /['()*]/g,
      (value) => `%${value.charCodeAt(0).toString(16)}`,
    );

    response.set({
      'Cache-Control': 'private, no-store',
      'Content-Type': attachment.mimeType,
      'Content-Length': String(content.byteLength),
      'Content-Disposition': `${download === '1' ? 'attachment' : 'inline'}; filename*=UTF-8''${name}`,
      'Content-Security-Policy': "sandbox; default-src 'none'",
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(Buffer.from(content));
  }
}
