import test from 'node:test';
import assert from 'node:assert/strict';
import { isPendingInvitation } from '../src/lib/adminInvitation.ts';

const at = '2026-12-10T13:00:00.000Z';

test('a pending invitation has an invite timestamp and has not been accepted or used', () => {
  assert.equal(isPendingInvitation({ invited_at: at }), true);
  assert.equal(isPendingInvitation({ invited_at: at, last_sign_in_at: null, email_confirmed_at: null, confirmed_at: null }), true);
  assert.equal(isPendingInvitation({ invited_at: at, last_sign_in_at: at }), false);
  assert.equal(isPendingInvitation({ invited_at: at, email_confirmed_at: at }), false);
  assert.equal(isPendingInvitation({ invited_at: at, confirmed_at: at }), false);
});

test('an account with no invitation is not cancellable as a pending invitation', () => {
  assert.equal(isPendingInvitation({}), false);
  assert.equal(isPendingInvitation({ invited_at: null, last_sign_in_at: null }), false);
  assert.equal(isPendingInvitation(null), false);
});
