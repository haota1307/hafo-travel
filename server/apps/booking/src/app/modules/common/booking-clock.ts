import { Injectable } from '@nestjs/common';

@Injectable()
export class BookingClock {
  now() {
    return new Date();
  }
}
