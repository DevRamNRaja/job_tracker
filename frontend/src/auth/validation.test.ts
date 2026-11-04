import { describe, expect, it } from 'vitest'

import { failedPasswordRules, loginSchema, registerSchema } from './validation'

const STRONG = 'Abcdefgh1!'

describe('failedPasswordRules (mirrors the backend policy)', () => {
  it('accepts a password that meets every rule', () => {
    expect(failedPasswordRules(STRONG)).toEqual([])
  })

  it('lists every failed rule at once, in the backend wording', () => {
    expect(failedPasswordRules('abc')).toEqual([
      'at least 10 characters',
      'an uppercase letter',
      'a number',
      'a special character',
    ])
  })

  it('counts characters like Python, not UTF-16 units', () => {
    // 7 characters, but .length would say 10 because each emoji is 2 UTF-16 units.
    expect(failedPasswordRules('Aa1!😀😀😀')).toContain('at least 10 characters')
  })

  it('limits bytes, not characters (bcrypt uses the first 72 bytes)', () => {
    const password = 'Aa1!' + 'é'.repeat(35) // 39 characters, 74 bytes
    expect(failedPasswordRules(password)).toEqual(['at most 72 bytes'])
  })

  it('accepts any Unicode digit as a number, like Python', () => {
    expect(failedPasswordRules('Abcdefgh!٣')).toEqual([]) // ٣ = Arabic-Indic three
  })

  it('does not count whitespace as a special character', () => {
    expect(failedPasswordRules('Abcdefgh1 ')).toEqual(['a special character'])
  })
})

describe('loginSchema', () => {
  it('only requires both fields, without the password policy', () => {
    expect(loginSchema.safeParse({ email: 'ram@mail.com', password: 'x' }).success).toBe(true)
    expect(loginSchema.safeParse({ email: '  ', password: '' }).success).toBe(false)
  })
})

describe('registerSchema', () => {
  const valid = {
    email: ' ram@mail.com ',
    user_name: '  Ram  ',
    password: STRONG,
    confirm_password: STRONG,
  }

  it('trims email and display name', () => {
    expect(registerSchema.parse(valid)).toMatchObject({ email: 'ram@mail.com', user_name: 'Ram' })
  })

  function errorsFor(values: Partial<typeof valid>) {
    const result = registerSchema.safeParse({ ...valid, ...values })
    return result.success ? {} : result.error.flatten().fieldErrors
  }

  it('puts a password mismatch on the confirmation field', () => {
    expect(errorsFor({ confirm_password: 'Different1!' })).toEqual({
      confirm_password: ['Passwords do not match'],
    })
  })

  it('reports the failed password rules in one message', () => {
    expect(errorsFor({ password: 'abc', confirm_password: 'abc' }).password).toEqual([
      'Password must contain at least 10 characters, an uppercase letter, a number, a special character',
    ])
  })

  it('rejects a blank display name and an address without a domain', () => {
    const errors = errorsFor({ user_name: '   ', email: 'ram@mail' })
    expect(errors.user_name).toEqual(['Enter a display name'])
    expect(errors.email).toEqual(['Enter a valid email address'])
  })
})
