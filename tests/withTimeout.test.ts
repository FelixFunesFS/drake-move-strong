import { describe, expect, test } from 'bun:test';
import { isTimeoutError, REQUEST_TIMEOUT_MESSAGE, withTimeout } from '../src/lib/withTimeout';

describe('withTimeout', () => {
  test('resolves when the task finishes before the deadline', async () => {
    const result = await withTimeout(Promise.resolve('booked'), 200);
    expect(result).toBe('booked');
  });

  test('rejects with a retryable timeout error when the deadline elapses', async () => {
    const slow = new Promise<string>(() => {});
    await expect(withTimeout(slow, 20)).rejects.toThrow(REQUEST_TIMEOUT_MESSAGE);
    try {
      await withTimeout(slow, 20);
    } catch (error) {
      expect(isTimeoutError(error)).toBe(true);
    }
  });

  test('passes underlying errors through unchanged', async () => {
    const failure = Promise.reject(new Error('Class is full'));
    await expect(withTimeout(failure, 200)).rejects.toThrow('Class is full');
  });
});