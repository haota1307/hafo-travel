import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ClientSession, Types } from 'mongoose';

import { ROLE } from '@common/constants/enum/role.enum';
import type { CUSTOMER_LIST_SORT_FIELDS } from '@common/constants/identity-list-sort.constants';
import type {
  CustomerOverview,
  ReviewAuthor,
  ListCustomersResponse,
} from '@common/interfaces/grpc/identity/v1/identity';
import {
  Role,
  type RoleModel,
  RoleModelName,
} from '@common/schemas/role.schema';
import {
  User,
  type UserModel,
  UserModelName,
} from '@common/schemas/user.schema';

import type { ListOrder } from '@identity/common/list-sort.util';
import { accountFullNameExpression } from '@identity/user/repositories/account-name.expression';
import { accountStatusExpression } from '@identity/user/repositories/account-status.expression';
import { supportStaffLookup } from '@identity/user/repositories/support-staff.lookup';

@Injectable()
export class UserRepository {
  constructor(
    @InjectModel(UserModelName) private readonly userModel: UserModel,
    @InjectModel(RoleModelName) private readonly roleModel: RoleModel,
  ) {}

  async create(data: Partial<User>, session: ClientSession): Promise<User> {
    const [user] = await this.userModel.create([data], { session });

    return user;
  }

  reviewAuthors(userIds: string[]) {
    return this.userModel
      .aggregate<ReviewAuthor>([
        { $match: { userId: { $in: userIds } } },
        {
          $project: {
            _id: 0,
            userId: 1,
            fullName: accountFullNameExpression,
            avatarUrl: '$avatar.url',
          },
        },
      ])
      .exec();
  }

  async listCustomers(
    page: number,
    limit: number,
    search: string,
    statuses: string[],
    order?: ListOrder<(typeof CUSTOMER_LIST_SORT_FIELDS)[number]>,
  ): Promise<ListCustomersResponse> {
    const filter = await this.getCustomerFilter();

    if (!filter) {
      return { customers: [], total: 0, statusCounts: [] };
    }

    const terms = search.split(/\s+/).filter(Boolean);
    const searchFilter = terms.map((term) => {
      const literal = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const match = { $regex: literal, $options: 'i' };

      return { $or: [{ fullName: match }, { email: match }] };
    });

    const locale = order?.locale ?? 'vi';
    const statusFilter = statuses.length
      ? [{ $match: { status: { $in: statuses } } }]
      : [];
    const [pageData] = await this.userModel
      .aggregate<ListCustomersResponse>([
        { $match: filter },
        {
          $project: {
            _id: 0,
            userId: 1,
            fullName: accountFullNameExpression,
            email: 1,
            phoneNumber: 1,
            supportStaffId: 1,
            createdAt: 1,
            status: accountStatusExpression,
            invitationDelivery: 1,
            invitationResendAt: 1,
          },
        },
        ...(searchFilter.length ? [{ $match: { $and: searchFilter } }] : []),
        {
          $facet: {
            customers: [
              ...statusFilter,
              {
                $set: {
                  statusOrder: {
                    $indexOfArray: [
                      locale === 'vi'
                        ? ['pending', 'locked', 'active']
                        : ['active', 'locked', 'pending'],
                      '$status',
                    ],
                  },
                },
              },
              {
                $sort: {
                  [order?.field === 'status'
                    ? 'statusOrder'
                    : order?.field === 'name'
                      ? 'fullName'
                      : (order?.field ?? 'createdAt')]: order?.direction ?? -1,
                  userId: 1,
                },
              },
              { $skip: (page - 1) * limit },
              { $limit: limit },
              supportStaffLookup(this.userModel.collection.name),
              {
                $project: {
                  userId: 1,
                  fullName: 1,
                  email: 1,
                  phoneNumber: 1,
                  supportStaffId: 1,
                  supportStaff: { $first: '$supportStaff' },
                  status: 1,
                  invitationDelivery: {
                    $cond: [
                      { $ne: ['$status', 'active'] },
                      '$invitationDelivery',
                      '$$REMOVE',
                    ],
                  },
                  invitationResendAt: {
                    $cond: [
                      { $ne: ['$status', 'active'] },
                      {
                        $dateToString: {
                          date: '$invitationResendAt',
                          format: '%Y-%m-%dT%H:%M:%S.%LZ',
                          onNull: '$$REMOVE',
                        },
                      },
                      '$$REMOVE',
                    ],
                  },
                  createdAt: {
                    $dateToString: {
                      date: '$createdAt',
                      format: '%Y-%m-%dT%H:%M:%S.%LZ',
                    },
                  },
                },
              },
            ],
            counts: [...statusFilter, { $count: 'total' }],
            statusCounts: [
              { $group: { _id: '$status', count: { $sum: 1 } } },
              { $project: { _id: 0, status: '$_id', count: 1 } },
            ],
          },
        },
        {
          $project: {
            customers: 1,
            statusCounts: 1,
            total: { $ifNull: [{ $first: '$counts.total' }, 0] },
          },
        },
      ])
      .collation({ locale, strength: 2 })
      .exec();

    return pageData ?? { customers: [], total: 0, statusCounts: [] };
  }

  async getCustomerOverview(
    current: { from: Date; to: Date },
    previous: { from: Date; to: Date },
    granularity: string,
  ): Promise<CustomerOverview> {
    const filter = await this.getCustomerFilter();

    if (!filter) {
      return { current: 0, previous: 0, buckets: [] };
    }

    const currentRange = { createdAt: { $gte: current.from, $lt: current.to } };
    const previousRange = {
      createdAt: { $gte: previous.from, $lt: previous.to },
    };
    const [result] = await this.userModel
      .aggregate<{
        buckets: { _id: Date; count: number }[];
        previous: { count: number }[];
      }>([
        { $match: { ...filter, $or: [currentRange, previousRange] } },
        {
          $facet: {
            buckets: [
              { $match: currentRange },
              {
                $group: {
                  _id: {
                    $max: [
                      current.from,
                      {
                        $dateTrunc: {
                          date: '$createdAt',
                          unit: granularity,
                          timezone: 'Asia/Ho_Chi_Minh',
                        },
                      },
                    ],
                  },
                  count: { $sum: 1 },
                },
              },
              { $sort: { _id: 1 } },
            ],
            previous: [{ $match: previousRange }, { $count: 'count' }],
          },
        },
      ])
      .exec();
    const buckets = (result?.buckets ?? []).map(({ _id, count }) => ({
      start: _id.toISOString(),
      count,
    }));

    return {
      current: buckets.reduce((total, { count }) => total + count, 0),
      previous: result?.previous[0]?.count ?? 0,
      buckets,
    };
  }

  private async getCustomerFilter() {
    const role = await this.roleModel
      .findOne({ name: ROLE.CLIENT })
      .select('_id')
      .lean()
      .exec();

    return role
      ? {
          deletedAt: null,
          roles: { $size: 1 },
          'roles.0': role._id,
          userId: { $type: 'string', $ne: '' },
        }
      : null;
  }

  getById(id: string) {
    return this.userModel.findOne({ _id: id, deletedAt: null }).exec();
  }

  getByUserId(userId: string, includePhoneNumber = false) {
    const query = this.userModel.findOne({ userId, deletedAt: null });

    if (includePhoneNumber) {
      query.select('+phoneNumber');
    }

    return query.populate<{ roles: Role[] }>('roles').exec();
  }

  getByEmail(email: string) {
    return this.userModel.findOne({ email, deletedAt: null }).exec();
  }

  async getAuthProfileByEmail(email: string) {
    const exact = await this.userModel
      .findOne({ email, deletedAt: null })
      .collation({ locale: 'simple' })
      .select('+passwordHash')
      .populate<{ roles: Role[] }>('roles')
      .exec();

    if (exact || email === email.toLowerCase()) {
      return exact;
    }

    return this.userModel
      .findOne({
        email: email.toLowerCase(),
        emailVerifiedAt: { $exists: true },
        deletedAt: null,
      })
      .select('+passwordHash')
      .populate<{ roles: Role[] }>('roles')
      .exec();
  }

  getAuthProfileById(profileId: Types.ObjectId) {
    return this.userModel
      .findOne({ _id: profileId, deletedAt: null })
      .populate<{ roles: Role[] }>('roles')
      .exec();
  }

  getAccessTarget(userId: string, session: ClientSession) {
    return this.userModel
      .findOne({ userId, deletedAt: null })
      .select('userId fullName firstName lastName roles +initialAdministrator')
      .session(session)
      .populate({
        path: 'roles',
        select: 'name displayName displayNameVi displayNameEn',
        retainNullValues: true,
      })
      .lean<
        | (Pick<
            User,
            | 'userId'
            | 'fullName'
            | 'firstName'
            | 'lastName'
            | 'initialAdministrator'
          > & {
            roles: (Role | null)[];
          })
        | null
      >()
      .exec();
  }

  setRoles(userId: string, roles: Types.ObjectId[], session: ClientSession) {
    return this.userModel
      .findOneAndUpdate(
        { userId, deletedAt: null, initialAdministrator: { $ne: true } },
        { $set: { roles } },
        { new: true, runValidators: true, session },
      )
      .populate<{ roles: Role[] }>('roles')
      .exec();
  }

  async exists(email: string): Promise<boolean> {
    const result = await this.userModel.exists({ email }).exec();

    return !!result;
  }

  async existsInsensitive(email: string): Promise<boolean> {
    const result = await this.userModel
      .exists({ email })
      .collation({ locale: 'en', strength: 2 })
      .exec();

    return !!result;
  }
}
