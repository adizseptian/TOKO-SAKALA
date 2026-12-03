export function toLocalDateKey(input: Date | string = new Date()): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  const target = Number.isNaN(date.getTime()) ? new Date() : date;
  const year = target.getFullYear();
  const month = String(target.getMonth() + 1).padStart(2, '0');
  const day = String(target.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function yesterdayLocalDateKey(reference: Date = new Date()): string {
  const prev = new Date(
    reference.getFullYear(),
    reference.getMonth(),
    reference.getDate() - 1,
    12,
    0,
    0,
    0,
  );
  return toLocalDateKey(prev);
}

export function parseLocalDateKey(dateKey: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

export function localDateKeyToIso(dateKey: string, referenceNow: Date = new Date()): string | null {
  const parsed = parseLocalDateKey(dateKey);
  if (!parsed) return null;
  if (dateKey.trim() === toLocalDateKey(referenceNow)) {
    return referenceNow.toISOString();
  }
  return parsed.toISOString();
}
