// Minh chứng của một lần tự đánh giá có thể thuộc năm học đang đánh giá hoặc một số năm học liền kề trước đó.
// Số năm liền kề do bảng quy định quyết định (giai đoạn chuyển tiếp: 3 năm; từ năm học 2029-2030: 0 năm).
// Hằng số dưới đây chỉ là giá trị mặc định khi chưa tải được quy định từ máy chủ.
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

export function sourceYearOptions(
  schoolYearName: string | null | undefined,
  windowYears: number = SOURCE_YEAR_WINDOW,
) {
  const start = startYearFromSchoolYearName(schoolYearName);
  if (start === null) return [];

  return Array.from({ length: Math.max(0, windowYears) + 1 }, (_, index) => {
    const value = start - index;
    return {
      label: index === 0 ? `${sourceYearLabel(value)} (năm học đang đánh giá)` : sourceYearLabel(value),
      value,
    };
  });
}

export function isSourceYearInWindow(
  schoolYearName: string | null | undefined,
  startYear: number,
  windowYears: number = SOURCE_YEAR_WINDOW,
) {
  const start = startYearFromSchoolYearName(schoolYearName);
  return start !== null && startYear <= start && startYear >= start - Math.max(0, windowYears);
}

export function windowDescription(windowYears: number) {
  return windowYears <= 0
    ? "Từ năm học này minh chứng chỉ được tính theo năm học hiện tại."
    : `Tự đánh giá dùng minh chứng của năm học đang đánh giá và ${windowYears} năm học liền kề trước đó.`;
}
