const generalRecommendation =
  /gợi ý|đề xuất|tư vấn|đi đâu|recommend|suggest|where to/i;
const specificSearch = /tìm|tour|trip/i;
const excludedInterest = /không thích|tránh|không muốn|avoid|do not|don't/i;
const minimumSharedWordLength = 3;

export function preferenceFilter(message: string) {
  if (excludedInterest.test(message)) {
    return undefined;
  }
  if (generalRecommendation.test(message)) {
    return () => true;
  }
  if (!specificSearch.test(message)) {
    return undefined;
  }

  const words = new Set(message.toLowerCase().split(/\s+/));

  return (text: string) =>
    text
      .toLowerCase()
      .split(/\s+/)
      .some(
        (word) => word.length >= minimumSharedWordLength && words.has(word),
      );
}
