import test from 'node:test'
import assert from 'node:assert/strict'
import { generateTemporaryPassword } from '../server/temporary-password.js'

test('temporary passwords are short, readable and contain letters and digits', () => {
  const passwords = Array.from({ length: 200 }, generateTemporaryPassword)
  for (const password of passwords) {
    assert.match(password, /^[A-HJ-KM-NP-Z2-9]{12}$/)
    assert.match(password, /[A-Z]/)
    assert.match(password, /[2-9]/)
  }
  assert.ok(new Set(passwords).size > 190)
})
