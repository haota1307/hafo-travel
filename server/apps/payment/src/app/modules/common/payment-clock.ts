import { Injectable } from '@nestjs/common';

@Injectable()
export class PaymentClock {
  now() {
    return new Date();
  }
}
