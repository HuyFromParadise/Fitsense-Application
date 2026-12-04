const COUNT_FORMATTER = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
});

/**
 * Unified integer formatter across all FitSense screens so step counts, calories,
 * and targets keep consistent comma thousands grouping regardless of OS locale.
 */
export function formatCount(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '0';
  }
  return COUNT_FORMATTER.format(Math.round(value));
}
