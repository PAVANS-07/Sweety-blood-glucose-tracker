const SLOTS = [
  { key: 'morning', label: 'Morning (fasting)', order: 1 },
  { key: 'after_breakfast', label: 'After breakfast', order: 2 },
  { key: 'after_lunch', label: 'After lunch', order: 3 },
  { key: 'after_dinner', label: 'After dinner', order: 4 },
];

const SLOT_LABELS = Object.fromEntries(SLOTS.map((s) => [s.key, s.label]));
const VALID_SLOTS = new Set(SLOTS.map((s) => s.key));

function isValidSlot(slot) {
  return typeof slot === 'string' && VALID_SLOTS.has(slot);
}

function getSlotLabel(slot) {
  return SLOT_LABELS[slot] || slot;
}

function formatDuplicateSlotMessage(slot) {
  const label = getSlotLabel(slot);
  const article = /^[aeiou]/i.test(label) ? 'an' : 'a';
  return `You already have ${article} ${label} reading for this date.`;
}

module.exports = {
  SLOTS,
  SLOT_LABELS,
  isValidSlot,
  getSlotLabel,
  formatDuplicateSlotMessage,
};
