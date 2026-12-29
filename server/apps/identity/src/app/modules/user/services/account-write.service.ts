import { ConflictException, Injectable } from '@nestjs/common';
import type { ClientSession } from 'mongoose';

import { KeyedWriteQueue } from '@common/utils/keyed-write-queue.util';

import {
  type AuditContext,
  type AuditMutation,
  AuditOutboxService,
} from '@identity/audit-outbox/services/audit-outbox.service';
import { RoleService } from '@identity/role/services/role.service';
import { internalUserProfileMapper } from '@identity/user/mappers/user-profile.mapper';
import {
  ManagedAccountRepository,
  type ManagedAccountRecord,
} from '@identity/user/repositories/managed-account.repository';
import type { AccountAudience } from '@identity/user/user-access';

@Injectable()
export class AccountWriteService {
  private readonly customerWrites = new KeyedWriteQueue();

  constructor(
    private readonly managedAccounts: ManagedAccountRepository,
    private readonly roles: RoleService,
    private readonly audit: AuditOutboxService,
  ) {}

  writeChange(
    current: ManagedAccountRecord,
    context: AuditContext,
    write: (session: ClientSession) => Promise<{ matchedCount: number }>,
    event: (
      before: ManagedAccountRecord,
      after: ManagedAccountRecord,
    ) => AuditMutation | undefined,
    audience: AccountAudience = 'internal',
    afterWrite?: (
      session: ClientSession,
      before: ManagedAccountRecord,
      after: ManagedAccountRecord,
    ) => Promise<void>,
  ) {
    return this.audit.transact(context, async (session) => {
      const before = await this.managedAccounts.getRequired(
        current.userId,
        audience,
        session,
      );

      if (!before.role._id.equals(current.role._id)) {
        throw new ConflictException('Account changed. Reload and try again.');
      }

      const result = await write(session);

      if (!result.matchedCount) {
        throw new ConflictException('Account changed. Reload and try again.');
      }

      const after = await this.managedAccounts.getRequired(
        current.userId,
        audience,
        session,
      );

      await afterWrite?.(session, before, after);

      return {
        value: internalUserProfileMapper(after, context.actorUserId ?? ''),
        event: event(before, after),
      };
    });
  }

  async withCurrentRole<T>(
    userId: string,
    operation: (user: ManagedAccountRecord) => Promise<T>,
    audience: AccountAudience = 'internal',
    additionalRoleId?: string,
  ) {
    if (audience === 'customer') {
      return this.customerWrites.run(userId, async () => {
        const current = await this.managedAccounts.getRequired(
          userId,
          audience,
        );

        return operation(current);
      });
    }

    const current = await this.managedAccounts.getRequired(userId, audience);
    const roleIds = [current.role._id.toHexString()];

    if (additionalRoleId) {
      roleIds.push(additionalRoleId);
    }

    return this.roles.withRoleLocks(roleIds, async () => {
      const user = await this.managedAccounts.getRequired(userId, audience);

      if (!current.role._id.equals(user.role._id)) {
        throw new ConflictException('Account changed. Reload and try again.');
      }

      return operation(user);
    });
  }
}
