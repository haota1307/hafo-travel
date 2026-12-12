import type { ClientGrpc } from '@nestjs/microservices';
import { type ClientSession, Types } from 'mongoose';

import type { AuthSessionModel } from '@common/schemas/auth-session.schema';

import type {
  AuditContext,
  AuditOutboxService,
} from '@identity/audit-outbox/services/audit-outbox.service';
import { AuthSessionRepository } from '@identity/auth/repositories/auth.repository';
import type { EmailOutboxService } from '@identity/email-outbox/services/email-outbox.service';
import type { RoleService } from '@identity/role/services/role.service';
import type {
  ManagedAccountRecord,
  ManagedAccountRepository,
} from '@identity/user/repositories/managed-account.repository';
import type { UserRepository } from '@identity/user/repositories/user.repository';
import { ManagedAccountService } from '@identity/user/services/managed-account.service';

describe('ManagedAccountService session revocation', () => {
  const session = {} as ClientSession;
  const role = { _id: new Types.ObjectId(), name: 'operator' };
  const userIds = ['user-1', 'user-2'];
  const input = { userIds, actorUserId: 'actor' };
  const deleteMany = jest.fn().mockReturnValue({
    exec: jest.fn().mockResolvedValue({ deletedCount: 2 }),
  });
  let rows: ManagedAccountRecord[];
  const accounts = {
    listByIds: jest.fn(async (ids: string[]) =>
      rows.filter((row) => ids.includes(row.userId)),
    ),
    setManyLocked: jest.fn(async (ids: string[], locked: boolean) => {
      const status = locked ? 'locked' : ('active' as const);
      rows = rows.map((row) =>
        ids.includes(row.userId) ? { ...row, status } : row,
      );

      return { matchedCount: ids.length };
    }),
    softDeleteMany: jest.fn(async (ids: string[]) => ({
      matchedCount: ids.length,
    })),
  };
  const roles = {
    withRoleLocks: (_roleIds: string[], write: () => Promise<unknown>) =>
      write(),
  };
  const audit = {
    async transactBatch<T>(
      _context: AuditContext,
      write: (session: ClientSession) => Promise<{ value: T }>,
    ) {
      return (await write(session)).value;
    },
  };
  const service = new ManagedAccountService(
    accounts as unknown as ManagedAccountRepository,
    {} as UserRepository,
    roles as unknown as RoleService,
    new AuthSessionRepository({ deleteMany } as unknown as AuthSessionModel),
    audit as unknown as AuditOutboxService,
    {} as ClientGrpc,
    {} as EmailOutboxService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    const now = new Date();
    rows = userIds.map((userId) => ({
      _id: new Types.ObjectId(),
      userId,
      role,
      email: `${userId}@example.test`,
      fullName: 'Test User',
      status: 'active',
      initialAdministrator: false,
      createdAt: now,
      updatedAt: now,
    }));
  });

  it('revokes every selected account in one session delete when locking a batch', async () => {
    await expect(
      service.setManyStatus({ ...input, locked: true }, 'lock-process'),
    ).resolves.toEqual({ updatedCount: 2 });

    expect(accounts.setManyLocked).toHaveBeenCalledTimes(1);
    expect(accounts.setManyLocked).toHaveBeenCalledWith(
      userIds,
      true,
      expect.any(String),
      session,
    );
    expect(deleteMany).toHaveBeenCalledTimes(1);
    expect(deleteMany).toHaveBeenCalledWith(
      { profileId: { $in: rows.map((row) => row._id) } },
      { session },
    );

    deleteMany.mockClear();
    await service.setManyStatus({ ...input, locked: false }, 'unlock-process');
    expect(deleteMany).not.toHaveBeenCalled();
  });

  it('revokes sessions in the same transaction when deleting accounts', async () => {
    await expect(service.deleteMany(input, 'delete-process')).resolves.toEqual({
      updatedCount: 2,
    });

    expect(accounts.softDeleteMany).toHaveBeenCalledWith(
      userIds,
      input.actorUserId,
      expect.any(String),
      session,
    );
    expect(deleteMany).toHaveBeenCalledTimes(1);
    expect(deleteMany).toHaveBeenCalledWith(
      { profileId: { $in: rows.map((row) => row._id) } },
      { session },
    );
  });
});
