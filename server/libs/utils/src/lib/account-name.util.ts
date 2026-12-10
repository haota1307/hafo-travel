export type AccountName = {
  fullName?: string | null;
  firstName?: string | null;
  lastName?: string | null;
};

export function getAccountFullName({
  fullName,
  firstName,
  lastName,
}: AccountName) {
  return (
    fullName?.trim() ||
    [lastName?.trim(), firstName?.trim()].filter(Boolean).join(' ')
  );
}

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
