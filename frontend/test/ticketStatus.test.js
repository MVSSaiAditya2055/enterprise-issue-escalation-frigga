
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveStatusSelection } from '../src/utils/ticketStatus.js';

test('untouched status selection defaults to the first available transition', () => {
  assert.equal(
    resolveStatusSelection('', ['in_progress']),
    'in_progress'
  );
});

test('explicit valid status selection is preserved', () => {
  assert.equal(
    resolveStatusSelection('closed', ['in_progress', 'closed']),
    'closed'
  );
});

test('invalid status selection is rejected', () => {
  assert.equal(
    resolveStatusSelection('invalid', ['in_progress']),
    ''
  );
});

test('previously selected but unavailable status is rejected', () => {
  assert.equal(
    resolveStatusSelection('in_progress', ['resolved']),
    ''
  );
});

test('no available transitions produce no selection', () => {
  assert.equal(resolveStatusSelection('', []), '');
  assert.equal(resolveStatusSelection('resolved', []), '');
});
