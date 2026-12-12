import type { AccountName } from '@common/utils/account-name.util';

function trimStoredName(field: keyof AccountName) {
  return {
    $trim: {
      input: {
        $cond: [{ $eq: [{ $type: `$${field}` }, 'string'] }, `$${field}`, ''],
      },
    },
  };
}

export const accountFullNameExpression = {
  $let: {
    vars: { canonicalName: trimStoredName('fullName') },
    in: {
      $cond: [
        { $ne: ['$$canonicalName', ''] },
        '$$canonicalName',
        {
          $trim: {
            input: {
              $concat: [
                trimStoredName('lastName'),
                ' ',
                trimStoredName('firstName'),
              ],
            },
          },
        },
      ],
    },
  },
};
