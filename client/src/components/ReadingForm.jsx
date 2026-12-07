import { useEffect, useState } from 'react';
import { SLOTS } from '../utils/slots';
import { getLocalTodayISO } from '../utils/dates';
import { validateReadingForm } from '../utils/validation';

export default function ReadingForm({
  initialValues = null,
  existingReadings = [],
  defaultDate,
  defaultSlot,
  onSubmit,
  onCancel,
  submitLabel = 'Save reading',
}) {
  const isEdit = Boolean(initialValues?.id);
  const [date, setDate] = useState(initialValues?.date || defaultDate || getLocalTodayISO());
  const [slot, setSlot] = useState(initialValues?.slot || defaultSlot || SLOTS[0].key);
  const [value, setValue] = useState(
    initialValues?.value !== undefined && initialValues?.value !== null
      ? String(initialValues.value)
      : ''
  );
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initialValues) {
      setDate(initialValues.date || getLocalTodayISO());
      setSlot(initialValues.slot || SLOTS[0].key);
      setValue(
        initialValues.value !== undefined && initialValues.value !== null
          ? String(initialValues.value)
          : ''
      );
      setError('');
    }
  }, [initialValues]);

  useEffect(() => {
    if (!isEdit && defaultDate) {
      setDate(defaultDate);
    }
  }, [isEdit, defaultDate]);

  useEffect(() => {
    if (!isEdit && defaultSlot) {
      setSlot(defaultSlot);
    }
  }, [isEdit, defaultSlot]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    const validationError = validateReadingForm(
      { date, slot, value },
      existingReadings,
      initialValues?.id ?? null
    );
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        date,
        slot,
        value: Number(String(value).trim()),
      });
      if (!isEdit) {
        setValue('');
      }
    } catch (err) {
      setError(err.message || 'Could not save reading.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      <div className="form-group">
        <label className="form-label" htmlFor="reading-date">
          Date
        </label>
        <input
          id="reading-date"
          name="date"
          type="date"
          className="form-input"
          value={date}
          onChange={(e) => {
            setDate(e.target.value);
            setError('');
          }}
        />
      </div>

      <div className="form-group">
        <label className="form-label" htmlFor="reading-slot">
          Time slot
        </label>
        <select
          id="reading-slot"
          name="slot"
          className="form-select"
          value={slot}
          onChange={(e) => {
            setSlot(e.target.value);
            setError('');
          }}
        >
          {SLOTS.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      <div className="form-group">
        <label className="form-label" htmlFor="reading-value">
          Glucose (mg/dl)
        </label>
        <input
          id="reading-value"
          name="value"
          type="text"
          inputMode="numeric"
          placeholder="e.g. 112"
          className="form-input"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError('');
          }}
        />
      </div>

      <div className="btn-row">
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Saving...' : submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
