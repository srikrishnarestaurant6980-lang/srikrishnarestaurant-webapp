import test from 'node:test';
import assert from 'node:assert/strict';
import { addIndiaDays, indiaDayKey, indiaDayRange, indiaReportPeriods, orderCode } from '../indiaDay.js';
import { offerEligible, rankEligibleOffers } from '../offerRules.js';

test('India calendar date follows the Asia/Kolkata boundary', () => {
  assert.equal(indiaDayKey(new Date('2026-12-28T18:29:59.000Z')), '2026-12-28');
  assert.equal(indiaDayKey(new Date('2026-12-28T18:30:00.000Z')), '2026-12-29');
});

test('daily date arithmetic handles month and year boundaries', () => {
  assert.equal(addIndiaDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addIndiaDays('2027-01-01', -1), '2026-12-31');
  assert.equal(addIndiaDays('2028-02-28', 1), '2028-02-29');
});

test('date ranges include the full end date in India time', () => {
  const range = indiaDayRange('2026-06-15', '2026-06-15');
  assert.equal(range.start.toISOString(), '2026-06-14T18:30:00.000Z');
  assert.equal(range.end.toISOString(), '2026-06-15T18:30:00.000Z');
});

test('invalid or reversed date ranges return a client error', () => {
  assert.throws(() => indiaDayRange('2026-02-30', '2026-03-01'), { status: 400 });
  assert.throws(() => indiaDayRange('2026-03-02', '2026-03-01'), { status: 400 });
});

test('weekly and monthly report periods use India dates and Monday week starts', () => {
  const periods = indiaReportPeriods(new Date('2026-12-29T04:00:00.000Z'));
  assert.deepEqual(periods.today, { startDay: '2026-12-29', endDay: '2026-12-29' });
  assert.deepEqual(periods.week, { startDay: '2026-12-28', endDay: '2027-01-03' });
  assert.deepEqual(periods.month, { startDay: '2026-12-01', endDay: '2026-12-31' });
});

test('order IDs keep the daily sequence and date together', () => {
  assert.equal(orderCode('2026-12-29', 1), 'SK-20261229-001');
  assert.equal(orderCode('2026-12-29', 1000), 'SK-20261229-1000');
});

test('offers require an active available item, minimum spend, and prior qualifying bookings', () => {
  const offer = { validUntil: '2026-12-31T18:29:59.999Z', minAmount: 100, requiredOrders: 2, freeFood: { available: true } };
  const now = new Date('2026-12-29T12:00:00.000Z');
  assert.equal(offerEligible(offer, { total: 100, qualifyingBookings: 2, now }), true);
  assert.equal(offerEligible(offer, { total: 99, qualifyingBookings: 2, now }), false);
  assert.equal(offerEligible(offer, { total: 100, qualifyingBookings: 1, now }), false);
  assert.equal(offerEligible({ ...offer, freeFood: { available: false } }, { total: 200, qualifyingBookings: 3, now }), false);
  assert.equal(offerEligible({ ...offer, validUntil: '2026-12-28T18:29:59.999Z' }, { total: 200, qualifyingBookings: 3, now }), false);
});

test('eligible offers choose the strongest minimum spend, then qualifying count', () => {
  const offers = [{ minAmount: 100, requiredOrders: 5 }, { minAmount: 200, requiredOrders: 1 }, { minAmount: 100, requiredOrders: 8 }];
  assert.equal(rankEligibleOffers(offers)[0], offers[1]);
  assert.equal(rankEligibleOffers(offers)[1], offers[2]);
});
