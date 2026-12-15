import { randomInt } from 'node:crypto'

// Exclude visually ambiguous letters and digits. Generate each character
// independently with a cryptographically secure, unbiased random source.
const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ'
const digits = '23456789'
const alphabet = letters + digits

export function generateTemporaryPassword() {
  let password
  do {
    password = Array.from({ length: 12 }, () => alphabet[randomInt(alphabet.length)]).join('')
  } while (!/[A-Z]/.test(password) || !/[2-9]/.test(password))
  return password
}
