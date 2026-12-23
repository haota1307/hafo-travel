import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

import type { KafkaMessageMetadata } from '@common/interfaces/kafka/kafka-envelope.dto';
import type { RefundChangedDto } from '@common/interfaces/kafka/payment-events.dto';

import { consumeBookingRefundChange } from '@booking/reservation/repositories/booking-refund.repository';

@Injectable()
export class BookingRefundService {
  constructor(private readonly database: DataSource) {}

  apply(event: RefundChangedDto, metadata: KafkaMessageMetadata) {
    return this.database.transaction((manager) =>
      consumeBookingRefundChange(manager, event, metadata),
    );
  }
}
