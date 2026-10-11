// Minh chứng của một lần tự đánh giá có thể thuộc năm học đang đánh giá hoặc 3 năm học liền kề trước đó.
export const SOURCE_YEAR_WINDOW = 3;

export function startYearFromSchoolYearName(name: string | null | undefined) {
  const match = /^(\d{4})-(\d{4})$/.exec((name ?? "").trim());
  if (!match) return null;

  const start = Number(match[1]);
  return Number(match[2]) === start + 1 ? start : null;
}

export function sourceYearLabel(startYear: number) {
  return `${startYear}-${startYear + 1}`;
}

export function sourceYearOptions(schoolYearName: string | null | undefined) {
  const start = startYearFromSchoolYearName(schoolYearName);
  if (start === null) return [];

  return Array.from({ length: SOURCE_YEAR_WINDOW + 1 }, (_, index) => {
    const value = start - index;
    return {
      label: index === 0 ? `${sourceYearLabel(value)} (năm học đang đánh giá)` : sourceYearLabel(value),
      value,
    };
  });
}

export function isSourceYearInWindow(schoolYearName: string | null | undefined, startYear: number) {
  const start = startYearFromSchoolYearName(schoolYearName);
  return start !== null && startYear <= start && startYear >= start - SOURCE_YEAR_WINDOW;
}
