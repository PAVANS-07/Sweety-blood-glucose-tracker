import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import ReadingForm from './ReadingForm';
import { getLocalTodayISO } from '../utils/dates';

function getTomorrowLocalISO() {
  const dt = new Date();
  dt.setDate(dt.getDate() + 1);
  return getLocalTodayISO(dt);
}

describe('ReadingForm', () => {
  test('shows validation message when glucose value is missing', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<ReadingForm onSubmit={onSubmit} defaultDate={getLocalTodayISO()} />);

    await user.click(screen.getByRole('button', { name: /save reading/i }));

    expect(screen.getByRole('alert')).toHaveTextContent('Please enter a glucose value.');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('shows validation message when glucose value is out of range or not a whole number', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<ReadingForm onSubmit={onSubmit} defaultDate={getLocalTodayISO()} />);

    const valueInput = screen.getByLabelText(/glucose \(mg\/dl\)/i);
    await user.type(valueInput, '39');
    await user.click(screen.getByRole('button', { name: /save reading/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Value must be between 40 and 600 mg/dl.'
    );

    await user.clear(valueInput);
    await user.type(valueInput, '601');
    await user.click(screen.getByRole('button', { name: /save reading/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Value must be between 40 and 600 mg/dl.'
    );

    await user.clear(valueInput);
    await user.type(valueInput, '112.5');
    await user.click(screen.getByRole('button', { name: /save reading/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Value must be between 40 and 600 mg/dl.'
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('shows validation message when date is in the future', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const tomorrow = getTomorrowLocalISO();

    render(<ReadingForm onSubmit={onSubmit} defaultDate={getLocalTodayISO()} />);

    const dateInput = screen.getByLabelText(/date/i);
    await user.clear(dateInput);
    await user.type(dateInput, tomorrow);
    await user.type(screen.getByLabelText(/glucose \(mg\/dl\)/i), '110');
    await user.click(screen.getByRole('button', { name: /save reading/i }));

    expect(screen.getByRole('alert')).toHaveTextContent('Date cannot be in the future.');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('shows validation message for duplicate slot on the same date', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const today = getLocalTodayISO();

    render(
      <ReadingForm
        onSubmit={onSubmit}
        defaultDate={today}
        existingReadings={[{ id: 1, date: today, slot: 'after_lunch', value: 140 }]}
      />
    );

    await user.selectOptions(screen.getByLabelText(/time slot/i), 'after_lunch');
    await user.type(screen.getByLabelText(/glucose \(mg\/dl\)/i), '145');
    await user.click(screen.getByRole('button', { name: /save reading/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'You already have an After lunch reading for this date.'
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test('submits valid reading and displays API error message if rejected by server', async () => {
    const user = userEvent.setup();
    const onSubmit = vi
      .fn()
      .mockRejectedValueOnce(new Error('You already have a Morning (fasting) reading for this date.'))
      .mockResolvedValueOnce({});

    const today = getLocalTodayISO();
    render(<ReadingForm onSubmit={onSubmit} defaultDate={today} />);

    await user.type(screen.getByLabelText(/glucose \(mg\/dl\)/i), '98');
    await user.click(screen.getByRole('button', { name: /save reading/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        date: today,
        slot: 'morning',
        value: 98,
      });
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You already have a Morning (fasting) reading for this date.'
    );

    await user.click(screen.getByRole('button', { name: /save reading/i }));
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(2);
    });
  });
});
