import type { PipelineStage } from 'mongoose';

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
            firstName: { $ifNull: ['$firstName', ''] },
            lastName: { $ifNull: ['$lastName', ''] },
          },
        },
        { $limit: 1 },
      ],
      as: 'supportStaff',
    },
  };
}
