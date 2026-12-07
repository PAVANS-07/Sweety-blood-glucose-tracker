import { getLocalTodayISO } from './dates';
import { formatDuplicateSlotMessage, SLOT_LABELS } from './slots';

export function validateReadingForm(
  { date, slot, value },
  existingReadings = [],
  editingId = null,
  now = new Date()
) {
  const rawValue = value === undefined || value === null ? '' : String(value).trim();
  if (rawValue === '') {
    return 'Please enter a glucose value.';
  }

  if (!/^-?\d+$/.test(rawValue)) {
    return 'Value must be between 40 and 600 mg/dl.';
  }

  const num = Number(rawValue);
  if (!Number.isInteger(num) || num < 40 || num > 600) {
    return 'Value must be between 40 and 600 mg/dl.';
  }

  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return 'Please enter a valid date.';
  }

  const today = getLocalTodayISO(now);
  if (date > today) {
    return 'Date cannot be in the future.';
  }

  if (!slot || !SLOT_LABELS[slot]) {
    return 'Please select a valid reading slot.';
  }

  const sameDayOthers = existingReadings.filter(
    (r) => r.date === date && (editingId == null || r.id !== editingId)
  );

  if (sameDayOthers.length >= 4) {
    return 'You can add only 4 readings per day.';
  }

  if (sameDayOthers.some((r) => r.slot === slot)) {
    return formatDuplicateSlotMessage(slot);
  }

  return null;
}

export function getGlucoseStatus(value) {
  if (value < 70) return { label: 'Low', className: 'badge-low' };
  if (value <= 140) return { label: 'In range', className: 'badge-normal' };
  return { label: 'Elevated', className: 'badge-high' };
}
