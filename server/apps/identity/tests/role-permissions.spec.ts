import { type ClientSession, model, Types } from 'mongoose';

import { PERMISSION } from '@common/constants/enum/role.enum';
import { Role, RoleSchema } from '@common/schemas/role.schema';
import type { UserModel } from '@common/schemas/user.schema';

import { RoleRepository } from '@identity/role/repositories/role.repository';

describe('RoleRepository permission updates', () => {
  const roles = model<Role>('RolePermissionTest', RoleSchema);
  const repository = new RoleRepository(roles, {} as UserModel);
  const id = new Types.ObjectId().toString();
  const session = {} as ClientSession;
  const legacy = 'UI:dashboard/tour-quotes' as PERMISSION;
  const current = [legacy, PERMISSION.UI_DASHBOARD_BOOKINGS];
  const granted = [...current, PERMISSION.BOOKING_GET_ALL];

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('validates only the changes and preserves unrelated legacy codes', async () => {
    const write = jest
      .spyOn(roles.collection, 'findOneAndUpdate')
      .mockResolvedValue(null);

    await repository.update(id, { permissions: granted }, current, session);
    await repository.update(id, { permissions: current }, granted, session);

    expect(write).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ permissions: current }),
      expect.objectContaining({
        $addToSet: { permissions: { $each: [PERMISSION.BOOKING_GET_ALL] } },
      }),
      expect.anything(),
    );
    expect(write).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ permissions: granted }),
      expect.objectContaining({
        $pullAll: { permissions: [PERMISSION.BOOKING_GET_ALL] },
      }),
      expect.anything(),
    );
  });

  it('stops a mixed update if the original selection has changed', async () => {
    const write = jest
      .spyOn(roles.collection, 'findOneAndUpdate')
      .mockResolvedValue(null);
    const permissions = [legacy, PERMISSION.BOOKING_CREATE];

    await expect(
      repository.update(id, { permissions }, current, session),
    ).resolves.toBeNull();
    expect(write).toHaveBeenCalledTimes(1);
  });
});
