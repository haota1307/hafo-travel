import type { Metadata, ServerUnaryCall } from '@grpc/grpc-js';
import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  BOOKING_SERVICE_METHODS,
  BOOKING_SERVICE_NAME,
  type BookingBalance,
  type BookingBalanceRequest,
  type BookingOverviewQuery,
  type TourRevenueRanking,
  type CreateBookingPaymentRequest,
  type CreateCustomerBookingPaymentRequest,
  type CustomerBookingIdRequest,
  type CustomerBookingPaymentResponse,
  type GetCustomerBookingPaymentRequest,
  type PaymentBookingsQuery,
  type ReissueBookingPaymentRequest,
  type UpdateCustomerBookingPaymentRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import type {
  CreateRefundResponse,
  Payment,
  RefundInput,
} from '@common/interfaces/grpc/payment/v1/payment';
import { grpcCallContext } from '@common/utils/rpc.util';

import { BookingPaymentService } from '@booking/reservation/services/booking-payment.service';
import { BookingRefundService } from '@booking/reservation/services/booking-refund.service';

@Controller()
export class BookingPaymentController {
  constructor(
    private readonly payments: BookingPaymentService,
    private readonly refunds: BookingRefundService,
  ) {}

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.GET_TOUR_REVENUE)
  tourRevenue(
    query: BookingOverviewQuery,
    metadata: Metadata,
    call: ServerUnaryCall<BookingOverviewQuery, TourRevenueRanking>,
  ) {
    return this.payments.tourRevenue(query, grpcCallContext(metadata, call));
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.LIST_PAYMENT_BOOKINGS,
  )
  list(request: PaymentBookingsQuery) {
    return this.payments.options(request);
  }

  @GrpcMethod(BOOKING_SERVICE_NAME, BOOKING_SERVICE_METHODS.GET_BOOKING_BALANCE)
  balance(
    { id }: BookingBalanceRequest,
    metadata: Metadata,
    call: ServerUnaryCall<BookingBalanceRequest, BookingBalance>,
  ) {
    return this.payments.balance(id, grpcCallContext(metadata, call));
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.CREATE_BOOKING_PAYMENT,
  )
  create(
    request: CreateBookingPaymentRequest,
    metadata: Metadata,
    call: ServerUnaryCall<CreateBookingPaymentRequest, Payment>,
  ) {
    return this.payments.create(request, grpcCallContext(metadata, call));
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.CREATE_BOOKING_REFUND,
  )
  createRefund(
    request: RefundInput,
    metadata: Metadata,
    call: ServerUnaryCall<RefundInput, CreateRefundResponse>,
  ) {
    return this.refunds.create(request, grpcCallContext(metadata, call));
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.REISSUE_BOOKING_PAYMENT,
  )
  reissue(
    request: ReissueBookingPaymentRequest,
    metadata: Metadata,
    call: ServerUnaryCall<ReissueBookingPaymentRequest, Payment>,
  ) {
    return this.payments.reissue(request, grpcCallContext(metadata, call));
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.CREATE_CUSTOMER_BOOKING_PAYMENT,
  )
  createCustomer(
    request: CreateCustomerBookingPaymentRequest,
    metadata: Metadata,
    call: ServerUnaryCall<
      CreateCustomerBookingPaymentRequest,
      CustomerBookingPaymentResponse
    >,
  ) {
    return this.payments.createCustomer(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.GET_CUSTOMER_BOOKING_PAYMENT,
  )
  getCustomer(
    request: GetCustomerBookingPaymentRequest,
    metadata: Metadata,
    call: ServerUnaryCall<
      GetCustomerBookingPaymentRequest,
      CustomerBookingPaymentResponse
    >,
  ) {
    return this.payments.getCustomer(request, grpcCallContext(metadata, call));
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.GET_CURRENT_CUSTOMER_BOOKING_PAYMENT,
  )
  currentCustomer(
    request: CustomerBookingIdRequest,
    metadata: Metadata,
    call: ServerUnaryCall<
      CustomerBookingIdRequest,
      CustomerBookingPaymentResponse
    >,
  ) {
    return this.payments.currentCustomer(
      request,
      grpcCallContext(metadata, call),
    );
  }

  @GrpcMethod(
    BOOKING_SERVICE_NAME,
    BOOKING_SERVICE_METHODS.UPDATE_CUSTOMER_BOOKING_PAYMENT,
  )
  updateCustomer(
    request: UpdateCustomerBookingPaymentRequest,
    metadata: Metadata,
    call: ServerUnaryCall<
      UpdateCustomerBookingPaymentRequest,
      CustomerBookingPaymentResponse
    >,
  ) {
    return this.payments.updateCustomer(
      request,
      grpcCallContext(metadata, call),
    );
  }
}
