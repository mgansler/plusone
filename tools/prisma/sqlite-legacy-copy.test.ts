import assert from 'node:assert/strict'
import { test } from 'node:test'

import { convertValue, toBooleanInteger, toDateTimeText, toDecimalText } from './sqlite-legacy-copy.ts'

test('converts Prisma 7 DateTime values to the text Prisma 8 stores', () => {
  assert.equal(toDateTimeText(1_735_470_000_123), '2024-12-29T11:00:00.123Z')
  assert.equal(toDateTimeText(1_735_470_000_123n), '2024-12-29T11:00:00.123Z')
  assert.equal(toDateTimeText('1735470000123'), '2024-12-29T11:00:00.123Z')
  assert.equal(toDateTimeText('2024-12-29T11:00:00.123Z'), '2024-12-29T11:00:00.123Z')
  assert.equal(toDateTimeText('2024-12-29 11:00:00'), '2024-12-29T11:00:00.000Z')
  assert.equal(toDateTimeText('2024-12-29T12:00:00+01:00'), '2024-12-29T11:00:00.000Z')
  assert.equal(toDateTimeText('2024-12-29T12:00:00+0100'), '2024-12-29T11:00:00.000Z')
  assert.equal(toDateTimeText('2024-12-29'), '2024-12-29T00:00:00.000Z')
  assert.equal(toDateTimeText(null), null)
})

test('refuses values that are no date and time', () => {
  assert.throws(() => toDateTimeText('yesterday'), /not a date and time/)
  assert.throws(() => toDateTimeText(new Uint8Array([1])), /blob/)
})

test('converts Prisma 7 Decimal values to decimal text', () => {
  assert.equal(toDecimalText(1000), '1000')
  assert.equal(toDecimalText(1000n), '1000')
  assert.equal(toDecimalText(12.5), '12.5')
  assert.equal(toDecimalText(1e-7), '0.0000001')
  assert.equal(toDecimalText('0012.50'), '12.50')
  assert.equal(toDecimalText('-0.00'), '0.00')
  assert.equal(toDecimalText(null), null)
  assert.throws(() => toDecimalText('1e5'), /not a decimal number/)
  assert.throws(() => toDecimalText(Number.NaN), /not a decimal number/)
})

test('keeps booleans as 0 and 1', () => {
  assert.equal(toBooleanInteger(1n), 1)
  assert.equal(toBooleanInteger(0), 0)
  assert.equal(toBooleanInteger('true'), 1)
  assert.throws(() => toBooleanInteger(2), /not a boolean/)
})

test('passes other codecs through unchanged', () => {
  const blob = new Uint8Array([1, 2, 3])
  assert.equal(convertValue('sqlite/blob@1', blob), blob)
  assert.equal(convertValue('sqlite/json@1', '{"a":1}'), '{"a":1}')
  assert.equal(convertValue('sqlite/integer@1', 5n), 5n)
})
