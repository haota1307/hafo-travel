export const accountStatusExpression = {
  $switch: {
    branches: [
      {
        case: { $eq: [{ $type: '$lockedAt' }, 'date'] },
        then: 'locked',
      },
      {
        case: {
          $or: [
            { $ne: [{ $ifNull: ['$passwordHash', ''] }, ''] },
            { $ne: [{ $ifNull: ['$googleSubject', ''] }, ''] },
          ],
        },
        then: 'active',
      },
    ],
    default: 'pending',
  },
};
