const { validateReadingInput } = require('../src/utils/validation');
const { getReportRanges, getLocalTodayISO, isValidISODate } = require('../src/utils/dates');
const { formatDuplicateSlotMessage } = require('../src/utils/slots');

describe('Date and report range helpers', () => {
  test('computes exact ranges for 2026-10-15', () => {
    const ranges = getReportRanges('2026-10-15');
    expect(ranges).toEqual({
      daily: { from: '2026-10-15', to: '2026-10-15' },
      monthToDate: { from: '2026-10-01', to: '2026-10-15' },
      previousMonth: { from: '2026-09-01', to: '2026-09-30' },
    });
  });

  test('computes previous month across year boundary and leap February', () => {
    expect(getReportRanges('2026-01-10').previousMonth).toEqual({
      from: '2025-12-01',
      to: '2025-12-31',
    });
    expect(getReportRanges('2024-03-05').previousMonth).toEqual({
      from: '2024-02-01',
      to: '2024-02-29',
    });
  });

  test('validates calendar dates strictly', () => {
    expect(isValidISODate('2026-10-15')).toBe(true);
    expect(isValidISODate('2026-02-30')).toBe(false);
    expect(isValidISODate('not-a-date')).toBe(false);
  });

  test('formats local calendar date without UTC shift', () => {
    const fixed = new Date(2026, 9, 15, 23, 55, 0);
    expect(getLocalTodayISO(fixed)).toBe('2026-10-15');
  });
});

describe('Reading validation helpers', () => {
  const fixedNow = new Date(2026, 9, 15, 12, 0, 0);

  test('rejects missing glucose value', () => {
    expect(validateReadingInput({ date: '2026-10-15', slot: 'morning', value: '' }, fixedNow)).toEqual({
      error: 'Please enter a glucose value.',
    });
    expect(validateReadingInput({ date: '2026-10-15', slot: 'morning' }, fixedNow)).toEqual({
      error: 'Please enter a glucose value.',
    });
  });

  test('rejects non-integers and values outside 40-600', () => {
    expect(validateReadingInput({ date: '2026-10-15', slot: 'morning', value: 39 }, fixedNow)).toEqual({
      error: 'Value must be between 40 and 600 mg/dl.',
    });
    expect(validateReadingInput({ date: '2026-10-15', slot: 'morning', value: 601 }, fixedNow)).toEqual({
      error: 'Value must be between 40 and 600 mg/dl.',
    });
    expect(validateReadingInput({ date: '2026-10-15', slot: 'morning', value: 110.5 }, fixedNow)).toEqual({
      error: 'Value must be between 40 and 600 mg/dl.',
    });
    expect(validateReadingInput({ date: '2026-10-15', slot: 'morning', value: 'abc' }, fixedNow)).toEqual({
      error: 'Value must be between 40 and 600 mg/dl.',
    });
  });

  test('rejects future dates relative to server local date', () => {
    expect(validateReadingInput({ date: '2026-10-16', slot: 'morning', value: 100 }, fixedNow)).toEqual({
      error: 'Date cannot be in the future.',
    });
  });

  test('formats duplicate slot message with filled slot name', () => {
    expect(formatDuplicateSlotMessage('after_lunch')).toBe(
      'You already have an After lunch reading for this date.'
    );
    expect(formatDuplicateSlotMessage('morning')).toBe(
      'You already have a Morning (fasting) reading for this date.'
    );
  });
});
