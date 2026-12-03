const LEADING_PACK_COUNT_RE = /^\d+\s+(?!(?:kg|g|gr|gram|mg|ml|l|liter|ons|cc|cm|m)\b)([a-zA-Z\u00C0-\u024F].*)$/i;

export function stripLeadingPackCount(rawUnit: string): string {
  const trimmed = rawUnit.trim();
  const match = LEADING_PACK_COUNT_RE.exec(trimmed);
  return match ? match[1].trim() : trimmed;
}

export function hasLeadingPackCount(rawUnit: string): boolean {
  return LEADING_PACK_COUNT_RE.test(rawUnit.trim());
}

export function extractPackUnitLabel(unit: string): string {
  const cleaned = stripLeadingPackCount(unit).replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  const firstWord = cleaned.split(/\s+/)[0];
  return firstWord || 'Kemasan';
}

export function formatCatalogUnitDisplay(unit: string, packSize: number): string {
  const cleaned = stripLeadingPackCount(unit);
  if (!cleaned) {
    return packSize > 1 ? `Kemasan (${packSize} pcs)` : 'Pcs';
  }
  if (cleaned.includes('(')) {
    return cleaned;
  }
  return packSize > 1 ? `${cleaned} (${packSize} pcs)` : cleaned;
}

export function buildNormalizedUnitString(rawUnit: string, packSize: number): string {
  const withoutParens = stripLeadingPackCount(rawUnit).replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  const baseName = withoutParens || (packSize > 1 ? 'Kemasan' : 'Pcs');
  return packSize > 1 ? `${baseName} (${packSize} pcs)` : baseName;
}
