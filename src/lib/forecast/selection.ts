/**
 * The selected day is local state, so it can outlive a shorter forecast after a
 * new place is loaded. Fall back to the first day rather than rendering none.
 */
export function activeDayIndex(dayCount: number, selectedIndex: number) {
  return selectedIndex >= 0 && selectedIndex < dayCount ? selectedIndex : 0;
}
