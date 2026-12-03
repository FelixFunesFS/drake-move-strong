import { expect, test } from 'bun:test';
import { validatedAppOrigin } from '../supabase/functions/_shared/appOrigin';

test('checkout accepts the actual project preview origin', () => {
  const origin = 'https://657753c6-fd88-4314-976e-6e827d7c1d60.lovableproject.com';
  expect(validatedAppOrigin(origin)).toBe(origin);
});
test('payment return URLs support project preview, published site and local development', () => {
  for (const origin of ['https://www.drake.fitness', 'https://drake.fitness', 'https://drake-move-strong.lovable.app', 'http://localhost:8080', 'https://id-preview--657753c6-fd88-4314-976e-6e827d7c1d60.lovable.app']) {
    expect(validatedAppOrigin(origin)).toBe(origin);
  }
});
test('payment return URLs reject unrelated projects and unsafe URL forms', () => {
  for (const origin of [null, 'null', 'https://other.lovableproject.com', 'https://www.drake.fitness.evil.com', 'http://www.drake.fitness', 'https://www.drake.fitness:8443', 'https://user:password@www.drake.fitness', 'https://www.drake.fitness/path', 'https://www.drake.fitness?redirect=evil', 'https://www.drake.fitness/#evil']) {
    expect(() => validatedAppOrigin(origin)).toThrow();
  }
});