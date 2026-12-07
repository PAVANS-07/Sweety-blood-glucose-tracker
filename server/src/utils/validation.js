const { isValidISODate, getLocalTodayISO } = require('./dates');
const { isValidSlot } = require('./slots');

function validateReadingInput({ date, slot, value }, now = new Date()) {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
    return { error: 'Please enter a glucose value.' };
  }

  let numericValue;
  if (typeof value === 'number') {
    if (!Number.isInteger(value)) {
      return { error: 'Value must be between 40 and 600 mg/dl.' };
    }
    numericValue = value;
  } else if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^-?\d+$/.test(trimmed)) {
      return { error: 'Value must be between 40 and 600 mg/dl.' };
    }
    numericValue = Number(trimmed);
  } else {
    return { error: 'Value must be between 40 and 600 mg/dl.' };
  }

  if (!Number.isInteger(numericValue) || numericValue < 40 || numericValue > 600) {
    return { error: 'Value must be between 40 and 600 mg/dl.' };
  }

  if (!isValidISODate(date)) {
    return { error: 'Please enter a valid date.' };
  }

  const today = getLocalTodayISO(now);
  if (date > today) {
    return { error: 'Date cannot be in the future.' };
  }

  if (!isValidSlot(slot)) {
    return { error: 'Please select a valid reading slot.' };
  }

  return {
    value: numericValue,
    date,
    slot,
  };
}

module.exports = {
  validateReadingInput,
};
