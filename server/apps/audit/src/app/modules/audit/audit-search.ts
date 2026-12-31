const vietnameseLetters: Record<string, string> = {
  a: 'aàáạảãâầấậẩẫăằắặẳẵ',
  d: 'dđ',
  e: 'eèéẹẻẽêềếệểễ',
  i: 'iìíịỉĩ',
  o: 'oòóọỏõôồốộổỗơờớợởỡ',
  u: 'uùúụủũưừứựửữ',
  y: 'yỳýỵỷỹ',
};

function escapeSearchText(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function auditSearchPattern(search: string) {
  const normalized = search
    .normalize('NFD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replaceAll('đ', 'd');
  const pattern = escapeSearchText(normalized).replace(
    /[adeiouy]/g,
    (letter) => '[' + vietnameseLetters[letter] + ']',
  );

  return new RegExp(pattern, 'i');
}
