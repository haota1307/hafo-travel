import type { PipelineStage } from 'mongoose';

import { accountFullNameExpression } from '@identity/user/repositories/account-name.expression';

export function supportStaffLookup(collection: string): PipelineStage.Lookup {
  return {
    $lookup: {
      from: collection,
      localField: 'supportStaffId',
      foreignField: 'userId',
      pipeline: [
        { $match: { deletedAt: null, userId: { $type: 'string', $ne: '' } } },
        {
          $project: {
            _id: 0,
            userId: 1,
            fullName: accountFullNameExpression,
          },
        },
        { $limit: 1 },
      ],
      as: 'supportStaff',
    },
  };
}
