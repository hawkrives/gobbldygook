// Remembers, on this device only, whether the student is trying the new audit
// and which area they meant where a name covers several.

const ENABLED = "gobbldygook-audit"
const choicesKey = (studentId: string) =>
  `gobbldygook-audit-choices-${studentId}`

export type Choices = Readonly<Record<string, string>>

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    // Some browsers block storage. The audit works without it.
    return null
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) {
      localStorage.removeItem(key)
    } else {
      localStorage.setItem(key, value)
    }
  } catch {
    // As above
  }
}

export function loadEnabled(): boolean {
  return read(ENABLED) === "on"
}

export function saveEnabled(enabled: boolean) {
  write(ENABLED, enabled ? "on" : null)
}

export function loadChoices(studentId: string): Choices {
  try {
    const saved: unknown = JSON.parse(read(choicesKey(studentId)) ?? "{}")
    if (typeof saved !== "object" || saved === null) {
      return {}
    }
    return Object.fromEntries(
      Object.entries(saved).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    )
  } catch {
    return {}
  }
}

export function saveChoices(studentId: string, choices: Choices) {
  write(choicesKey(studentId), JSON.stringify(choices))
}
