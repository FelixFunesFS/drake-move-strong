import { describe, expect, test } from 'bun:test';
import { BILLING_OFFERS, bookingWithinWindow, renewalCredits } from '../src/lib/billingRules';

describe('Drake membership policies', () => {
  test('rollover off expires unused credits and grants eight', () => {
    expect(renewalCredits(6, 8, false, 4)).toBe(8);
  });
  test('rollover on carries credits up to the configured cap', () => {
    expect(renewalCredits(6, 8, true, 4)).toBe(12);
    expect(renewalCredits(2, 8, true, 4)).toBe(10);
  });
  test('booking opens exactly 30 days out, not earlier', () => {
    const now = new Date('2026-12-03T12:00:00Z');
    expect(bookingWithinWindow(new Date('2027-01-02T12:00:00Z'), now)).toBe(true);
    expect(bookingWithinWindow(new Date('2027-01-02T12:00:01Z'), now)).toBe(false);
  });
  test('booking closes 15 minutes before class start', () => {
    const now = new Date('2026-12-03T12:00:00Z');
    expect(bookingWithinWindow(new Date('2026-12-03T12:15:00Z'), now)).toBe(true);
    expect(bookingWithinWindow(new Date('2026-12-03T12:14:59Z'), now)).toBe(false);
  });
  test('intro grants two free classes', () => {
    expect(BILLING_OFFERS[0].classes).toBe(2);
    expect(BILLING_OFFERS[0].price).toBe(0);
  });
  test('first cycle costs exactly half of the $250 renewal', () => {
    expect(BILLING_OFFERS[3].price).toBe(125);
    expect(BILLING_OFFERS[3].renewal).toBe(250);
    expect(BILLING_OFFERS[3].price * 2).toBe(BILLING_OFFERS[3].renewal);
  });
  test('Foundation costs $225 for eight classes', () => {
    expect(BILLING_OFFERS[1].price).toBe(225);
    expect(BILLING_OFFERS[1].classes).toBe(8);
  });
});