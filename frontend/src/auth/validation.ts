// Form rules for login and register. They give fast feedback in the browser;
// the backend stays the authority and checks everything again.

import { z } from 'zod'

// --- password policy: mirrors password_policy_errors() in backend/app/core/security.py ---

export const PASSWORD_MIN_LENGTH = 10
export const PASSWORD_MAX_BYTES = 72

const utf8 = new TextEncoder()

interface PasswordRule {
  /** Same wording as the backend, so both sides produce the same message. */
  label: string
  isMet: (password: string) => boolean
}

export const PASSWORD_RULES: readonly PasswordRule[] = [
  {
    label: `at least ${PASSWORD_MIN_LENGTH} characters`,
    // Array.from counts characters like Python's len(); .length would count an emoji as 2.
    isMet: (password) => Array.from(password).length >= PASSWORD_MIN_LENGTH,
  },
  {
    label: `at most ${PASSWORD_MAX_BYTES} bytes`,
    // bcrypt only uses the first 72 bytes, so the backend limits bytes, not characters.
    isMet: (password) => utf8.encode(password).length <= PASSWORD_MAX_BYTES,
  },
  { label: 'an uppercase letter', isMet: (password) => /[A-Z]/.test(password) },
  { label: 'a lowercase letter', isMet: (password) => /[a-z]/.test(password) },
  {
    label: 'a number',
    // \p{Nd} = any Unicode digit, like Python's \d. JavaScript's \d only matches 0-9.
    isMet: (password) => /\p{Nd}/u.test(password),
  },
  { label: 'a special character', isMet: (password) => /[^A-Za-z0-9\s]/.test(password) },
]

export function failedPasswordRules(password: string): string[] {
  return PASSWORD_RULES.filter((rule) => !rule.isMet(password)).map((rule) => rule.label)
}

// --- form schemas -------------------------------------------------------------------

export const USER_NAME_MAX_LENGTH = 100

// Deliberately loose: the backend's EmailStr decides. A stricter check here could reject
// addresses the server accepts.
const BASIC_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email'),
  // No policy check on login: the backend only compares against the stored hash.
  password: z.string().min(1, 'Enter your password'),
})

export const registerSchema = z
  .object({
    email: z
      .string()
      .trim()
      .min(1, 'Enter your email')
      .regex(BASIC_EMAIL, 'Enter a valid email address'),
    user_name: z
      .string()
      .trim()
      .min(1, 'Enter a display name')
      .max(USER_NAME_MAX_LENGTH, `At most ${USER_NAME_MAX_LENGTH} characters`),
    password: z.string().superRefine((password, ctx) => {
      const failed = failedPasswordRules(password)
      if (failed.length > 0) {
        ctx.addIssue({ code: 'custom', message: `Password must contain ${failed.join(', ')}` })
      }
    }),
    confirm_password: z.string(),
  })
  .refine((values) => values.password === values.confirm_password, {
    path: ['confirm_password'],
    message: 'Passwords do not match',
  })

export type LoginInput = z.input<typeof loginSchema>
export type RegisterInput = z.input<typeof registerSchema>
export type RegisterValues = z.output<typeof registerSchema>
