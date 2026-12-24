import { PERMISSION } from '@common/constants/enum/role.enum';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';

export function canReadPayments(actor: AuthenticatedActor) {
  return [
    PERMISSION.UI_DASHBOARD_BOOKINGS,
    PERMISSION.BOOKING_GET_ALL,
    PERMISSION.UI_DASHBOARD_PAYMENTS,
    PERMISSION.PAYMENT_READ,
  ].every((permission) => actor.permissions.includes(permission));
}
