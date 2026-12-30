import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { promisify } from 'node:util';

import {
  Injectable,
  type INestMicroservice,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ClientGrpcProxy } from '@nestjs/microservices';
import { getConnectionToken, MongooseModule } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { PDFDocument } from 'pdf-lib';
import type { Connection } from 'mongoose';

import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import { GrpcLoggingInterceptor } from '@common/interceptors/grpc-logging.interceptor';
import type { ListAuditEventsResponse } from '@common/interfaces/grpc/audit/v1/audit';
import type { Booking } from '@common/interfaces/grpc/booking/v1/booking';
import type {
  Refund,
  RefundAttachment,
} from '@common/interfaces/grpc/payment/v1/payment';
import type {
  AuditReceiptDto,
  AuditSubmissionDto,
} from '@common/interfaces/kafka/audit-events.dto';
import { KafkaEvent, KafkaService } from '@common/kafka';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';

import { AuditController } from '@bff/audit/controllers/audit.controller';
import { PaymentCreateController } from '@bff/payment/controllers/payment-create.controller';
import { RefundAttachmentController } from '@bff/payment/controllers/refund-attachment.controller';
import { RefundController } from '@bff/payment/controllers/refund.controller';
import { AuditHistoryFixture } from '@bff/test/audit-history-fixture';
import { auditKafka, topics } from '@bff/test/audit-kafka-fixture';
import { bookingFixture } from '@bff/test/fixtures/booking.fixture';
import { freePort } from '@bff/test/fixtures/network.fixture';
import { BookingPaymentController } from '@booking/reservation/controllers/booking-payment.controller';
import { BookingPaymentRepository } from '@booking/reservation/repositories/booking-payment.repository';
import { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';
import { RefundAttachmentMediaModule } from '@media/refund-attachment.module';
import { describePayment, PaymentFixture } from '@payment/test/payment-fixture';
import { PaymentKafkaFixture } from '@payment/test/payment-kafka-fixture';

jest.mock(
  '@common/audit-delivery/topics',
  () => jest.requireActual('@bff/test/audit-kafka-fixture').topics,
);

const mongoUri = process.env['OUTBOX_TEST_MONGODB_URL'] ?? '';
const describeAttachments =
  mongoUri && process.env['BOOKING_TEST_DATABASE_URL']
    ? describePayment
    : describe.skip;

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWP4z8AAAAMBAQCc479ZAAAAAElFTkSuQmCC',
  'base64',
);
let pdf: Buffer;
const maxBytes = 10 * 1024 * 1024;
const testRefundBrowser =
  process.env['REFUND_BROWSER_TEST'] && process.env['PLAYWRIGHT_MODULE']
    ? it
    : it.skip;
const testRefundAudit = process.env['KAFKA_TEST_BROKERS'] ? it : it.skip;

describeAttachments('Private refund attachments over BFF HTTP', () => {
  const booking = bookingFixture();
  const audit = process.env['KAFKA_TEST_BROKERS']
    ? new AuditHistoryFixture(mongoUri)
    : undefined;
  const kafka = audit && new PaymentKafkaFixture();
  const payment = new PaymentFixture({}, kafka);
  let media: INestMicroservice;
  let mediaClient: ClientGrpcProxy;
  let mediaDatabase: Connection;
  let mediaUnavailable = false;
  let base: string;

  beforeAll(async () => {
    const proof = await PDFDocument.create();
    proof.addPage();
    pdf = Buffer.from(await proof.save());

    const auditClient = await audit?.startService();

    if (kafka) {
      for (const topic of Object.values(kafka.topics)) {
        await kafka.createTopic(topic);
      }

      payment.producerOptions.mode = 'BOTH';
    }

    const options = grpcOptions(GRPC_SERVICES.MEDIA_SERVICE, {
      host: '127.0.0.1',
      port: await freePort(),
    });
    const mediaModule = await Test.createTestingModule({
      imports: [
        MongooseModule.forRoot(mongoUri, {
          dbName: `refund_attachment_test_${randomUUID()}`,
        }),
        RefundAttachmentMediaModule,
      ],
    }).compile();
    media = mediaModule.createNestMicroservice({ ...options, logger: false });
    media.useGlobalInterceptors(new GrpcLoggingInterceptor(), {
      intercept(_context, next) {
        if (mediaUnavailable) {
          throw new ServiceUnavailableException();
        }

        return next.handle();
      },
    });
    mediaDatabase = mediaModule.get<Connection>(getConnectionToken());
    await media.listen();
    mediaClient = new ClientGrpcProxy(options.options);

    await payment.start(options);
    await booking.initialize();

    const payments = {
      provide: GRPC_SERVICES.PAYMENT_SERVICE,
      useValue: payment.client,
    };
    base = await booking.start({
      now: () => new Date(),
      permissions: (request) => {
        if (request.get('x-test-customer')) {
          return [];
        }

        const allowed = request.get('x-test-only')?.split(',');

        return [
          'UI:dashboard/bookings',
          'UI:dashboard/payments',
          'UI:dashboard/refunds',
          'booking.create',
          'booking.get_all',
          'booking.cancel',
          'payment.read',
          'payment.collect_cash',
          'refund.create',
          'refund.read',
          'refund.void',
          'audit.get_all',
        ].filter(
          (permission) =>
            permission !== request.get('x-test-deny') &&
            (!allowed || allowed.includes(permission)),
        );
      },
      rpc: {
        controllers: [BookingPaymentController],
        providers: [payments, BookingPaymentRepository, BookingPaymentService],
      },
      http: {
        controllers: [
          RefundController,
          RefundAttachmentController,
          PaymentCreateController,
          ...(auditClient ? [AuditController] : []),
        ],
        providers: [
          payments,
          { provide: GRPC_SERVICES.MEDIA_SERVICE, useValue: mediaClient },
          ...(auditClient
            ? [{ provide: GRPC_SERVICES.AUDIT_SERVICE, useValue: auditClient }]
            : []),
        ],
      },
    });
  });

  afterAll(async () => {
    await booking.close();
    await payment.close();
    mediaClient?.close();
    await mediaDatabase?.dropDatabase();
    await media?.close();
    await kafka?.close();
    await audit?.close();
  });

  function upload(
    id: string,
    file: Buffer,
    name: string,
    mimeType: string,
    uploadId = randomUUID(),
    headers = {},
  ) {
    const query = new URLSearchParams({ bookingId: id, uploadId });

    return fetch(`${base}/payments/refunds/attachments?${query}`, {
      method: 'POST',
      headers: {
        'Content-Type': mimeType,
        'X-Filename': encodeURIComponent(name),
        ...headers,
      },
      body: Uint8Array.from(file),
    });
  }

  function record(
    bookingId: string,
    attachmentIds: string[],
    key = randomUUID(),
    headers = {},
    amount = 100_000,
    occurredAt?: string,
  ) {
    return fetch(`${base}/payments/refunds`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': key,
        ...headers,
      },
      body: JSON.stringify({
        bookingId,
        attachmentIds,
        amount,
        occurredAt,
        reason: 'booking_cancelled',
        method: 'cash',
      }),
    });
  }

  it('rejects private refund attachment uploads without create permission', async () => {
    const denied = await upload(
      randomUUID(),
      pdf,
      'receipt.pdf',
      'application/pdf',
      randomUUID(),
      {
        'x-test-deny': 'refund.create',
      },
    );

    expect(denied.status).toBe(403);
  });

  async function fundedCancelledBooking() {
    const created = await booking.create(booking.body);
    expect({
      status: created.status,
      body: await created.clone().text(),
    }).toMatchObject({ status: 201 });
    const { id } = (await created.json()) as Booking;
    const paidAt = new Date().toISOString();
    const paid = await fetch(`${base}/payments/cash`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': randomUUID(),
      },
      body: JSON.stringify({
        bookingId: id,
        amount: 1_000_000,
        paymentType: 'deposit',
        occurredAt: paidAt,
      }),
    });
    expect({
      status: paid.status,
      body: await paid.clone().text(),
    }).toMatchObject({ status: 201 });
    const cancelled = await fetch(`${base}/bookings/${id}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reason: 'customer_requested',
        expectedPaidVnd: 1_000_000,
      }),
    });
    expect({
      status: cancelled.status,
      body: await cancelled.clone().text(),
    }).toMatchObject({ status: 201 });

    return { id, paidAt };
  }

  it('keeps the original content private and links a retry of the same refund exactly once', async () => {
    const { id } = await fundedCancelledBooking();

    const pdfUploadId = randomUUID();
    const pdfAtLimit = Buffer.concat([
      pdf,
      Buffer.alloc(maxBytes - pdf.length, 0x20),
    ]);
    const first = await upload(
      id,
      pdfAtLimit,
      'biên lai.pdf',
      'application/pdf',
      pdfUploadId,
    );
    expect({
      status: first.status,
      body: await first.clone().text(),
    }).toMatchObject({ status: 201 });
    const document = (await first.json()) as RefundAttachment;
    expect(document).toMatchObject({
      mediaId: pdfUploadId,
      name: 'biên lai.pdf',
      mimeType: 'application/pdf',
      bytes: maxBytes,
      uploadedBy: 'booking-staff',
      uploadedAt: expect.any(String),
    });
    const retried = await upload(
      id,
      pdfAtLimit,
      'biên lai.pdf',
      'application/pdf',
      pdfUploadId,
    );
    expect(await retried.json()).toEqual(document);

    const image = await upload(id, png, 'receipt.png', 'image/png');
    expect(image.status).toBe(201);
    const picture = (await image.json()) as RefundAttachment;
    expect(
      (await upload(id, Buffer.from('<svg/>'), 'receipt.png', 'image/png'))
        .status,
    ).toBe(400);
    expect(
      (
        await upload(
          id,
          Buffer.alloc(maxBytes + 1),
          'receipt.pdf',
          'application/pdf',
        )
      ).status,
    ).toBe(413);
    expect(
      (
        await record(
          id,
          Array.from({ length: 6 }, () => randomUUID()),
        )
      ).status,
    ).toBe(400);
    expect((await record(id, [picture.mediaId, picture.mediaId])).status).toBe(
      400,
    );
    expect(
      (
        await record(id, [picture.mediaId], randomUUID(), {
          'x-test-actor': 'other-staff',
        })
      ).status,
    ).toBe(404);
    const missingIds = [randomUUID(), randomUUID()];
    const missing = await record(id, [picture.mediaId, ...missingIds]);
    expect(missing.status).toBe(404);
    expect(await missing.json()).toMatchObject({
      message: `REFUND_ATTACHMENT_UNAVAILABLE:${missingIds.join(',')}`,
    });

    const key = randomUUID();
    const ids = [picture.mediaId, document.mediaId];
    const response = await record(id, ids, key);
    expect({
      status: response.status,
      body: await response.clone().text(),
    }).toMatchObject({ status: 201 });
    const refund = (await response.json()) as Refund;
    expect(refund.attachments).toEqual([picture, document]);
    expect(await (await record(id, ids, key)).json()).toEqual(refund);
    const list = await fetch(`${base}/payments/refunds/list?locale=vi`);
    expect(list.status).toBe(200);
    expect(await list.json()).toMatchObject({
      items: [{ refundId: refund.refundId, attachments: [picture, document] }],
      total: 1,
    });
    const linked = await record(id, ids);
    expect(linked.status).toBe(409);
    expect(await linked.json()).toMatchObject({
      message: `REFUND_ATTACHMENT_ALREADY_LINKED:${picture.mediaId}`,
    });

    const path = `${base}/payments/refunds/${refund.refundId}/attachments/${document.mediaId}`;
    mediaUnavailable = true;

    try {
      expect((await fetch(path)).status).toBe(503);
      expect(await (await record(id, ids, key)).json()).toEqual(refund);
    } finally {
      mediaUnavailable = false;
    }

    const bookingPath = `${base}/payments/refunds/booking/${id}/${refund.refundId}/attachments/${picture.mediaId}`;
    const download = await fetch(`${path}?download=1`);
    expect(download.status).toBe(200);
    expect(download.headers.get('content-disposition')).toMatch(/^attachment/);
    expect(download.headers.get('cache-control')).toBe('private, no-store');
    expect(Buffer.from(await download.arrayBuffer()).equals(pdfAtLimit)).toBe(
      true,
    );
    const preview = await fetch(bookingPath);
    expect(preview.status).toBe(200);
    expect(preview.headers.get('content-disposition')).toMatch(/^inline/);
    expect(Buffer.from(await preview.arrayBuffer())).toEqual(png);
    expect(
      (await fetch(path, { headers: { 'x-test-deny': 'refund.read' } })).status,
    ).toBe(403);
    expect(
      (await fetch(path, { headers: { 'x-test-customer': '1' } })).status,
    ).toBe(403);
    expect(
      (await fetch(bookingPath, { headers: { 'x-test-deny': 'payment.read' } }))
        .status,
    ).toBe(403);
    expect((await fetch(bookingPath.replace(id, randomUUID()))).status).toBe(
      404,
    );

    const removed = await fetch(path, { method: 'DELETE' });
    expect(removed.status).toBe(200);
    expect(await removed.json()).toEqual({ ...refund, attachments: [picture] });
    expect(await (await record(id, ids, key)).json()).toEqual({
      ...refund,
      attachments: [picture],
    });
    expect(
      await (await fetch(`${base}/payments/refunds/list?locale=vi`)).json(),
    ).toMatchObject({
      items: [{ refundId: refund.refundId, attachments: [picture] }],
      total: 1,
    });
    const relink = await record(id, [document.mediaId]);
    expect(relink.status).toBe(409);
    expect(await relink.json()).toMatchObject({
      message: `REFUND_ATTACHMENT_ALREADY_LINKED:${document.mediaId}`,
    });

    const voided = await fetch(
      `${base}/payments/refunds/${refund.refundId}/void`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Wrong receipt' }),
      },
    );
    expect(voided.status).toBe(200);
    expect(((await voided.json()) as Refund).attachments).toEqual([picture]);
    expect((await fetch(bookingPath)).status).toBe(200);
    expect((await fetch(path)).status).toBe(404);
  });

  it('binds a later upload to its chosen refund', async () => {
    const { id } = await fundedCancelledBooking();
    mediaUnavailable = true;
    let first: Refund;

    try {
      const recorded = await record(id, []);

      expect(recorded.status).toBe(201);
      first = (await recorded.json()) as Refund;
      expect((await upload(id, png, 'receipt.png', 'image/png')).status).toBe(
        503,
      );
    } finally {
      mediaUnavailable = false;
    }

    const second = (await (await record(id, [])).json()) as Refund;
    const uploadId = randomUUID();
    const path = `${base}/payments/refunds`;
    expect(
      (
        await fetch(
          `${path}/${first.refundId}/attachments/upload?uploadId=${uploadId}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/pdf',
              'X-Filename': 'receipt.pdf',
            },
            body: Uint8Array.from(pdf),
          },
        )
      ).status,
    ).toBe(201);
    expect(
      (
        await fetch(`${path}/${second.refundId}/attachments`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ attachmentIds: [uploadId] }),
        })
      ).status,
    ).toBe(404);
    const linked = await fetch(`${path}/${first.refundId}/attachments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ attachmentIds: [uploadId] }),
    });

    expect(await linked.json()).toMatchObject({
      ...first,
      attachments: [{ mediaId: uploadId }],
    });
  });

  it('replaces a removed file within the five-file limit and keeps the remaining files after void', async () => {
    const { id: bookingId } = await fundedCancelledBooking();
    const recorded = await record(bookingId, []);
    expect(recorded.status).toBe(201);
    const refund = (await recorded.json()) as Refund;
    expect(refund.attachments).toEqual([]);

    const balancePath = `${base}/payments/bookings/${bookingId}`;
    const balance = await (await fetch(balancePath)).json();
    expect(balance).toMatchObject({ paidVnd: 1_000_000 });
    const checkLimit = async () => {
      const overLimit = await record(bookingId, [], randomUUID(), {}, 900_001);
      expect(overLimit.status).toBe(409);
      expect(await overLimit.json()).toMatchObject({
        message: 'REFUND_LIMIT_EXCEEDED:900000',
      });
    };
    await checkLimit();

    const path = `${base}/payments/refunds/${refund.refundId}`;
    const reader = { 'x-test-only': 'UI:dashboard/refunds,refund.read' };
    const editor = {
      'x-test-only': `${reader['x-test-only']},refund.create`,
      'x-test-actor': 'receipt-staff',
    };
    const uploadFile = (
      name: string,
      id = randomUUID(),
      file = pdf,
      actor = editor,
    ) =>
      fetch(`${path}/attachments/upload?uploadId=${id}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/pdf',
          'X-Filename': name,
          ...actor,
        },
        body: Uint8Array.from(file),
      });
    const link = (ids: string[], headers = editor) =>
      fetch(`${path}/attachments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ attachmentIds: ids }),
      });
    const remove = (id: string, headers: Record<string, string> = editor) =>
      fetch(`${path}/attachments/${id}`, { method: 'DELETE', headers });

    const firstId = randomUUID();
    expect((await link([firstId])).status).toBe(404);
    expect(
      (await uploadFile('first.pdf', firstId, Buffer.from('bad PDF'))).status,
    ).toBe(400);
    expect(
      (await uploadFile('empty.pdf', randomUUID(), Buffer.from('%PDF-1.4')))
        .status,
    ).toBe(400);
    const uploaded = await uploadFile('first.pdf', firstId);
    expect(uploaded.status).toBe(201);
    const first = (await uploaded.json()) as RefundAttachment;
    expect(first).toMatchObject({
      mediaId: firstId,
      uploadedBy: 'receipt-staff',
      uploadedAt: expect.any(String),
    });
    expect((await link([firstId], { ...editor, ...reader })).status).toBe(403);

    const files = [first];

    for (const name of ['second.pdf', 'third.pdf', 'fourth.pdf']) {
      const stored = await uploadFile(name);
      expect(stored.status).toBe(201);
      files.push((await stored.json()) as RefundAttachment);
    }

    const firstLink = await link(files.map(({ mediaId }) => mediaId));
    expect({
      status: firstLink.status,
      body: await firstLink.clone().text(),
    }).toMatchObject({ status: 200 });
    expect(await firstLink.json()).toEqual({ ...refund, attachments: files });
    expect(await (await link([firstId])).json()).toEqual({
      ...refund,
      attachments: files,
    });

    const candidates = await Promise.all([
      uploadFile('fifth.pdf'),
      uploadFile('sixth.pdf'),
    ]);
    expect(candidates.map(({ status }) => status)).toEqual([201, 201]);
    const finalFiles = await Promise.all(
      candidates.map(async (file) => (await file.json()) as RefundAttachment),
    );
    const attempts = await Promise.all(
      finalFiles.map(({ mediaId }) => link([mediaId])),
    );
    expect(attempts.map(({ status }) => status).sort()).toEqual([200, 409]);
    const fifth =
      finalFiles[attempts.findIndex(({ status }) => status === 200)];
    const sixth =
      finalFiles[attempts.findIndex(({ status }) => status === 409)];
    files.push(fifth);

    const removedFile = files[1];
    const oldUrl = `${path}/attachments/${removedFile.mediaId}`;
    expect((await remove(removedFile.mediaId, reader)).status).toBe(403);
    expect((await remove(sixth.mediaId)).status).toBe(404);
    expect((await fetch(oldUrl, { headers: reader })).status).toBe(200);

    const otherBooking = await fundedCancelledBooking();
    const otherReceipt = (await (
      await record(otherBooking.id, [])
    ).json()) as Refund;
    const otherPath = `${base}/payments/refunds/${otherReceipt.refundId}`;
    expect(
      (
        await fetch(`${otherPath}/attachments/${removedFile.mediaId}`, {
          method: 'DELETE',
          headers: editor,
        })
      ).status,
    ).toBe(404);

    const removal = await Promise.all([
      remove(removedFile.mediaId),
      remove(removedFile.mediaId),
    ]);
    expect(removal.map(({ status }) => status).sort()).toEqual([200, 404]);
    files.splice(1, 1);
    expect(await removal.find(({ ok }) => ok)?.json()).toEqual({
      ...refund,
      attachments: files,
    });
    expect(
      (await fetch(`${oldUrl}?download=1`, { headers: reader })).status,
    ).toBe(404);
    const bookingUrl = `${base}/payments/refunds/booking/${bookingId}/${refund.refundId}/attachments/${removedFile.mediaId}`;
    expect((await fetch(bookingUrl)).status).toBe(404);
    expect((await link([removedFile.mediaId])).status).toBe(409);
    expect((await link([sixth.mediaId])).status).toBe(200);
    files.push(sixth);

    const details = await fetch(`${path}?locale=vi`, { headers: reader });
    expect(details.status).toBe(200);
    expect(await details.json()).toMatchObject({
      ...refund,
      attachments: files,
    });
    expect(await (await fetch(balancePath)).json()).toEqual(balance);
    await checkLimit();

    const voided = await fetch(`${path}/void`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Wrong receipt' }),
    });
    expect(voided.status).toBe(200);
    expect(await voided.json()).toMatchObject({
      attachments: files,
      voidedAt: expect.any(String),
    });
    expect((await link([sixth.mediaId])).status).toBe(409);
    expect((await uploadFile('after-void.pdf')).status).toBe(409);
    expect((await remove(firstId)).status).toBe(409);

    const download = await fetch(`${path}/attachments/${firstId}?download=1`, {
      headers: reader,
    });
    expect(download.status).toBe(200);
    expect(Buffer.from(await download.arrayBuffer())).toEqual(pdf);
  });

  testRefundAudit(
    'records each successful refund operation once in the Audit dashboard',
    async () => {
      const { id: bookingId, paidAt: occurredAt } =
        await fundedCancelledBooking();
      const key = randomUUID();
      const actor = { 'x-test-actor': 'refund-creator' };
      const recorded = await record(
        bookingId,
        [],
        key,
        actor,
        100_000,
        occurredAt,
      );
      expect(recorded.status).toBe(201);
      const refund = (await recorded.json()) as Refund;
      const repeated = await record(
        bookingId,
        [],
        key,
        actor,
        100_000,
        occurredAt,
      );
      expect(await repeated.json()).toEqual(refund);

      const auditPath = `${base}/audit/events?search=${refund.code}&modules=payments&page=1`;
      const read = async () => {
        const response = await fetch(auditPath, {
          headers: { 'x-test-only': 'audit.get_all' },
        });
        expect(response.status).toBe(200);

        return (await response.json()) as ListAuditEventsResponse;
      };
      expect(
        (await fetch(auditPath, { headers: { 'x-test-only': 'refund.read' } }))
          .status,
      ).toBe(403);
      await waitForKafka(async () => (await read()).events.length >= 1, 10000);
      const target = { type: 'refund', id: refund.refundId, code: refund.code };
      const receiptFields = [
        { name: 'bookingCode', after: refund.bookingCode },
        { name: 'amountVnd', after: '100000' },
        { name: 'paidAt', after: occurredAt },
      ];
      const createdEvent = {
        action: 'refund.create',
        actor: { type: 'staff', userId: refund.createdBy },
        occurredAt: refund.createdAt,
        target,
        changes: {
          details: {
            fields: [
              ...receiptFields,
              { name: 'status', after: 'active' },
              { name: 'attachmentCount', after: '0' },
            ],
          },
        },
      };
      expect((await read()).events).toMatchObject([createdEvent]);
      expect(refund.createdAt).not.toBe(occurredAt);

      const path = `${base}/payments/refunds/${refund.refundId}`;
      const fileName = 'private-refund-evidence.pdf';
      const attachmentActor = { 'x-test-actor': 'receipt-staff' };
      const receiptResponse = await upload(
        bookingId,
        pdf,
        fileName,
        'application/pdf',
        randomUUID(),
        attachmentActor,
      );
      expect(receiptResponse.status).toBe(201);
      const attachment = (await receiptResponse.json()) as RefundAttachment;

      const append = (headers = {}) =>
        fetch(`${path}/attachments`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...attachmentActor,
            ...headers,
          },
          body: JSON.stringify({ attachmentIds: [attachment.mediaId] }),
        });
      expect((await append({ 'x-test-deny': 'refund.create' })).status).toBe(
        403,
      );
      const appended = await append();
      expect(appended.status).toBe(200);
      expect(await appended.json()).toEqual({
        ...refund,
        attachments: [attachment],
      });
      expect((await append()).status).toBe(200);
      await waitForKafka(async () => (await read()).events.length >= 2, 10000);

      const removalActor = 'refund-evidence-editor';
      const remove = (headers = {}) =>
        fetch(`${path}/attachments/${attachment.mediaId}`, {
          method: 'DELETE',
          headers: { 'x-test-actor': removalActor, ...headers },
        });
      expect((await remove({ 'x-test-deny': 'refund.create' })).status).toBe(
        403,
      );
      expect((await remove()).status).toBe(200);
      expect((await remove()).status).toBe(404);
      expect((await append()).status).toBe(409);
      await waitForKafka(async () => (await read()).events.length >= 3, 10000);

      const voidActor = 'refund-reviewer';
      const voidReceipt = (headers = {}) =>
        fetch(`${path}/void`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-test-actor': voidActor,
            ...headers,
          },
          body: JSON.stringify({ reason: 'Wrong receipt' }),
        });
      expect((await voidReceipt({ 'x-test-deny': 'refund.void' })).status).toBe(
        403,
      );
      expect((await voidReceipt()).status).toBe(200);
      expect((await voidReceipt()).status).toBe(409);
      expect((await append()).status).toBe(409);
      const details = await fetch(`${path}?locale=vi`);
      expect(details.status).toBe(200);
      const voided = (await details.json()) as Refund;
      expect(voided).toMatchObject({
        createdBy: refund.createdBy,
        voidedBy: voidActor,
        attachments: [],
      });
      await waitForKafka(async () => (await read()).events.length >= 4, 10000);

      const events = (await read()).events;
      expect(events).toHaveLength(4);
      expect(events).toEqual(
        expect.arrayContaining([
          expect.objectContaining(createdEvent),
          expect.objectContaining({
            action: 'refund.appendAttachments',
            actor: { type: 'staff', userId: attachment.uploadedBy },
            occurredAt: expect.any(String),
            target,
            changes: {
              details: {
                fields: [
                  ...receiptFields,
                  { name: 'attachmentCount', before: '0', after: '1' },
                ],
              },
            },
          }),
          expect.objectContaining({
            action: 'refund.removeAttachment',
            actor: { type: 'staff', userId: removalActor },
            occurredAt: expect.any(String),
            target,
            changes: {
              details: {
                fields: [
                  ...receiptFields,
                  { name: 'attachmentCount', before: '1', after: '0' },
                ],
              },
            },
          }),
          expect.objectContaining({
            action: 'refund.void',
            actor: { type: 'staff', userId: voided.voidedBy },
            occurredAt: voided.voidedAt,
            target,
            changes: {
              details: {
                fields: [
                  ...receiptFields,
                  { name: 'status', before: 'active', after: 'voided' },
                ],
              },
            },
          }),
        ]),
      );
      const renderedData = JSON.stringify(events);
      expect(renderedData).not.toContain(attachment.mediaId);
      expect(renderedData).not.toContain(fileName);
      expect(renderedData).not.toMatch(/PDF-1\.|\/attachments\/|download=1/);
      expect(await read()).toMatchObject({
        catalog: expect.arrayContaining(
          events.map(({ action }) =>
            expect.objectContaining({
              action,
              target: 'refund',
              module: 'payments',
              vi: expect.any(String),
              en: expect.any(String),
            }),
          ),
        ),
      });

      const submissions: AuditSubmissionDto[] = [];
      const receipts: AuditReceiptDto[] = [];

      @Injectable()
      class RefundAuditObserver {
        @KafkaEvent(topics.auditSubmitted)
        submitted(payload: AuditSubmissionDto) {
          submissions.push(payload);
        }

        @KafkaEvent(topics.auditReceipt)
        acknowledged(payload: AuditReceiptDto) {
          receipts.push(payload);
        }
      }

      const observer = await auditKafka.startApp([RefundAuditObserver], {
        mode: 'CONSUMER',
        startPosition: 'EARLIEST',
      });
      const createdId = events.find(
        ({ action }) => action === 'refund.create',
      )?.eventId;
      const received = () =>
        receipts.filter(
          ({ eventId, result }) => eventId === createdId && result === 'stored',
        ).length;
      await waitForKafka(() => received() > 0);
      const original = submissions.find(
        ({ event }) => event.eventId === createdId,
      );

      if (!original) {
        throw new Error('Expected the original refund audit submission');
      }

      const producer = await auditKafka.startApp([], {
        mode: 'PRODUCER',
        clientId: 'payment',
      });
      const originalReceipts = received();
      await producer
        .get(KafkaService)
        .publish(topics.auditSubmitted, original, {
          key: refund.refundId,
          messageId: original.event.eventId,
          processId: original.event.processId,
        });
      await waitForKafka(() => received() > originalReceipts);
      expect((await read()).events).toEqual(events);
      await auditKafka.closeApp(producer);
      await auditKafka.closeApp(observer);
    },
  );

  testRefundBrowser(
    'retries, previews and downloads a later attachment in the browser',
    async () => {
      const { id: bookingId } = await fundedCancelledBooking();
      const recorded = await record(bookingId, []);
      expect(recorded.status).toBe(201);
      const refund = (await recorded.json()) as Refund;

      try {
        await promisify(execFile)(
          process.execPath,
          ['--test', 'test/refund-attachments-browser.test.mjs'],
          {
            cwd: resolve(process.cwd(), '../client'),
            env: {
              ...process.env,
              REFUND_BROWSER_BFF: base,
              REFUND_BROWSER_RECEIPT: JSON.stringify(refund),
            },
          },
        );
      } catch (error) {
        const failure = error as Error & { stdout?: string; stderr?: string };

        throw new Error(
          `${failure.message}\n${failure.stdout}\n${failure.stderr}`,
          { cause: error },
        );
      }
    },
    240_000,
  );
});
