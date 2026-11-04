import { PASSWORD_RULES } from '../auth/validation'

/** Live list of the password rules, so users see what is missing while typing. */
export function PasswordChecklist({ password }: { password: string }) {
  return (
    <ul className="list-unstyled small mt-2 mb-0" aria-label="Password requirements">
      {PASSWORD_RULES.map((rule) => {
        const met = rule.isMet(password)
        return (
          <li key={rule.label} className={met ? 'text-success' : 'text-body-secondary'}>
            <span aria-hidden="true">{met ? '✓' : '○'}</span> {rule.label}
            <span className="visually-hidden">{met ? ' (done)' : ' (missing)'}</span>
          </li>
        )
      })}
    </ul>
  )
}
