import { BadRequestException } from '@nestjs/common';

import type { UpdateInternalUserRequest } from '@common/interfaces/grpc/identity/v1/identity';
import { isAccountFullNameValid } from '@common/utils/account-name.util';
import { isDateOnly } from '@common/utils/date.util';

const vietnamDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Ho_Chi_Minh',
});

export function requireAccountName(value: string | undefined) {
  const fullName = value?.trim() ?? '';

  if (!isAccountFullNameValid(fullName)) {
    throw new BadRequestException('Invalid account name');
  }

  return fullName;
}

export function validateProfileContact({
  birthDate,
  phoneNumber,
  address,
}: Pick<UpdateInternalUserRequest, 'birthDate' | 'phoneNumber' | 'address'>) {
  if (
    birthDate &&
    (!isDateOnly(birthDate) || birthDate > vietnamDate.format(new Date()))
  ) {
    throw new BadRequestException('Invalid birth date');
  }
  if (phoneNumber && !isAccountPhoneNumber(phoneNumber)) {
    throw new BadRequestException('Invalid phone number');
  }
  if (address && address.length > 500) {
    throw new BadRequestException('Invalid address');
  }
}

function isAccountPhoneNumber(value: string) {
  if (value.length > 32 || !/^\+?[\d ().-]+$/.test(value)) {
    return false;
  }

  const digits = value.replace(/\D/g, '');

  return digits.length >= 7 && digits.length <= 15;
}
