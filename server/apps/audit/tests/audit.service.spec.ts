import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';

import { type AuditEventInput, normalizeAuditEvent } from '@audit/audit-event';
import { AuditRepository } from '@audit/repositories/audit.repository';
import { AuditService } from '@audit/services/audit.service';

const roleEvent: AuditEventInput = {
  eventId: 'd2d51882-1ff6-4388-a6af-86e171000001',
  schemaVersion: 1,
  source: 'identity',
  occurredAt: '2026-11-27T03:15:00Z',
  actor: { userId: 'admin-1' },
  action: 'role.update',
  target: { type: 'role', id: '000000000000000000000001' },
  changes: {
    roleUpdated: {
      description: { before: '', after: 'Quản lý tour' },
      permissions: { added: ['role.update', 'role.create'], removed: [] },
    },
  },
  processId: 'process-1',
};

const expiryEvent: AuditEventInput = {
  ...roleEvent,
  source: 'payment',
  actor: { type: 'system' },
  action: 'payment.expire',
  target: { type: 'payment', id: 'payment-1' },
  changes: {
    details: {
      fields: [{ name: 'status', before: 'PENDING', after: 'EXPIRED' }],
    },
  },
};

const userTarget = {
  type: 'user',
  id: 'internal-user',
  displayName: 'Nguyễn An',
};

describe('AuditService', () => {
  const duplicateEventId = { code: 11000, keyPattern: { eventId: 1 } };
  const repository = {
    create: jest.fn(),
    getByEventId: jest.fn(),
    list: jest.fn(),
    listPage: jest.fn(),
  };
  let module: TestingModule;
  let service: AuditService;

  beforeAll(async () => {
    module = await Test.createTestingModule({
      providers: [
        AuditService,
        { provide: AuditRepository, useValue: repository },
      ],
    }).compile();
    service = module.get(AuditService);
  });

  beforeEach(() => {
    jest.resetAllMocks();
  });

  afterAll(async () => {
    await module.close();
  });

  it('stores a role change and recognizes the same event with reordered permissions', async () => {
    await expect(service.appendAuditEvent(roleEvent)).resolves.toEqual({
      eventId: roleEvent.eventId,
      duplicate: false,
    });
    const storedEvent = repository.create.mock.calls[0][0];
    expect(storedEvent.changes.roleUpdated).toEqual({
      description: { before: '', after: 'Quản lý tour' },
      permissions: { added: ['role.create', 'role.update'], removed: [] },
    });

    repository.create.mockRejectedValue(duplicateEventId);
    repository.getByEventId.mockResolvedValue(storedEvent);

    await expect(
      service.appendAuditEvent({
        ...roleEvent,
        occurredAt: '2026-11-27T03:15:00.000+00:00',
        changes: {
          roleUpdated: {
            description: { before: '', after: 'Quản lý tour' },
            permissions: { added: ['role.create', 'role.update'], removed: [] },
          },
        },
      }),
    ).resolves.toEqual({ eventId: roleEvent.eventId, duplicate: true });
  });

  it('rejects reuse of an existing event ID with changed details', async () => {
    repository.create.mockRejectedValue(duplicateEventId);
    repository.getByEventId.mockResolvedValue(normalizeAuditEvent(roleEvent));

    await expect(
      service.appendAuditEvent({
        ...roleEvent,
        processId: 'different-process',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects a replay with extra data in a status field', async () => {
    repository.create.mockRejectedValue(duplicateEventId);
    repository.getByEventId.mockResolvedValue(normalizeAuditEvent(expiryEvent));

    const status = {
      name: 'status',
      before: 'PENDING',
      after: 'EXPIRED',
      note: 'private',
    };

    await expect(
      service.appendAuditEvent({
        ...expiryEvent,
        changes: { details: { fields: [status] } },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each([
    [],
    [{ name: 'status', before: 'EXPIRED', after: 'PENDING' }],
    [{ name: 'status', after: 'EXPIRED' }],
    [{ name: 'status', before: 'PENDING' }],
  ])('rejects incomplete or reversed payment expiry %j', async (...fields) => {
    await expect(
      service.appendAuditEvent({
        ...expiryEvent,
        changes: { details: { fields } },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('stores name snapshots and a newly added localized role name', async () => {
    const event: AuditEventInput = {
      ...roleEvent,
      actor: { userId: 'admin-1', displayName: 'Quản trị viên' },
      target: {
        type: 'role',
        id: '000000000000000000000001',
        displayNameVi: 'Điều hành',
      },
      changes: { roleUpdated: { displayNameVi: { after: 'Điều hành' } } },
    };

    await service.appendAuditEvent(event);

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: event.actor,
        target: event.target,
        changes: event.changes,
      }),
    );
  });

  it.each<Pick<AuditEventInput, 'action' | 'changes'>>([
    {
      action: 'user.update',
      changes: {
        userUpdated: {
          fullName: { before: 'Trần An', after: 'Nguyễn Minh An' },
        },
      },
    },
    {
      action: 'user.update',
      changes: { userUpdated: { firstName: { before: '', after: 'An' } } },
    },
    {
      action: 'user.update',
      changes: {
        userUpdated: {
          phoneNumberChanged: true,
          addressChanged: true,
          birthDateChanged: true,
        },
      },
    },
    {
      action: 'user.assign_roles',
      changes: {
        userRolesAssigned: {
          after: {
            id: '000000000000000000000001',
            name: 'operator',
            displayNameVi: 'Điều hành',
          },
        },
      },
    },
    {
      action: 'user.lock',
      changes: { userStatusChanged: { before: 'active', after: 'locked' } },
    },
    {
      action: 'user.unlock',
      changes: { userStatusChanged: { before: 'locked', after: 'pending' } },
    },
  ])('stores changes for $action', async (fields) => {
    await service.appendAuditEvent({
      ...roleEvent,
      target: userTarget,
      ...fields,
    });

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining(fields),
    );
  });

  it.each<Pick<AuditEventInput, 'action' | 'changes'>>([
    {
      action: 'user.update',
      changes: { userUpdated: { firstName: { before: 'An', after: 'An' } } },
    },
    {
      action: 'user.assign_roles',
      changes: { userRolesAssigned: {} },
    },
    {
      action: 'user.lock',
      changes: { userStatusChanged: { before: 'locked', after: 'active' } },
    },
    {
      action: 'user.unlock',
      changes: { userStatusChanged: { before: 'locked', after: 'unknown' } },
    },
  ])('rejects invalid changes for $action', async (fields) => {
    await expect(
      service.appendAuditEvent({ ...roleEvent, target: userTarget, ...fields }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('propagates other storage failures', async () => {
    const storageFailure = new Error('MongoDB unavailable');
    repository.create.mockRejectedValue(storageFailure);

    await expect(service.appendAuditEvent(roleEvent)).rejects.toBe(
      storageFailure,
    );
    expect(repository.getByEventId).not.toHaveBeenCalled();
  });

  it.each([
    { schemaVersion: 2 },
    { occurredAt: '2026-02-30T00:00:00Z' },
    { target: { type: 'user', id: 'user-1' } },
    { changes: { roleUpdated: { description: { before: '', after: '' } } } },
    { changes: { roleUpdated: { displayNameVi: {} } } },
  ])('rejects invalid event fields %o before writing', async (changes) => {
    await expect(
      service.appendAuditEvent({ ...roleEvent, ...changes }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('uses the last returned event as the cursor when the repository has more rows', async () => {
    const first = normalizeAuditEvent(roleEvent);
    const second = {
      ...first,
      eventId: 'd2d51882-1ff6-4388-a6af-86e171000000',
    };
    repository.list
      .mockResolvedValueOnce([first, second])
      .mockResolvedValueOnce([second]);

    const page = await service.listAuditEvents({ limit: 1 });
    expect(page.events).toEqual([first]);
    expect(page.nextCursor).toBeDefined();

    await expect(
      service.listAuditEvents({ limit: 1, cursor: page.nextCursor }),
    ).resolves.toEqual({ events: [second] });
    expect(repository.list).toHaveBeenLastCalledWith(
      expect.objectContaining({
        limit: 1,
        cursor: { occurredAt: first.occurredAt, eventId: first.eventId },
      }),
    );
  });

  it('rejects a malformed cursor before querying', async () => {
    await expect(
      service.listAuditEvents({ cursor: 'invalid-cursor' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.list).not.toHaveBeenCalled();
  });

  it('passes the sort for a numbered page with total and action counts', async () => {
    const event = normalizeAuditEvent(roleEvent);
    const result = {
      events: [event],
      total: 12,
      actionCounts: [
        { action: 'role.update', count: 12 },
        { action: 'role.create', count: 4 },
      ],
    };
    repository.listPage.mockResolvedValue(result);

    await expect(
      service.listAuditEvents({
        actions: ['role.update', 'user.lock'],
        search: '  Dieu hanh  ',
        limit: 10,
        page: 2,
        sort: { sortBy: 'actor', sortOrder: 'asc', locale: 'vi' },
      }),
    ).resolves.toMatchObject(result);
    expect(repository.listPage).toHaveBeenCalledWith(
      expect.objectContaining({
        actions: ['role.update', 'user.lock'],
        search: 'Dieu hanh',
        limit: 10,
        sort: { field: 'actor', direction: 1, locale: 'vi' },
      }),
      2,
    );
    expect(repository.list).not.toHaveBeenCalled();
  });

  it('rejects incompatible pagination, filters and sort options before querying', async () => {
    await expect(
      service.listAuditEvents({ page: 1, cursor: 'old-page' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.listAuditEvents({
        action: 'role.update',
        actions: ['role.create'],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.listAuditEvents({ sort: { sortBy: 'actor' } }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.listAuditEvents({
        page: 1,
        sort: { sortBy: 'invalid' },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.listPage).not.toHaveBeenCalled();
    expect(repository.list).not.toHaveBeenCalled();
  });
});
