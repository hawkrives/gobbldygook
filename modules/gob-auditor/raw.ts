/** The auditor's JSON isn't what we expect. The message says where. */
export class AuditFormatError extends Error {
  override name = "AuditFormatError"

  constructor(where: string, problem: string) {
    super(`Can't read the audit at ${where}: ${problem}`)
  }
}

/** A JSON object of unknown shape, with typed getters that check each field. */
export class Raw {
  readonly where: string
  private readonly value: Readonly<Record<string, unknown>>

  constructor(value: unknown, where: string) {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new AuditFormatError(where, "expected an object")
    }
    this.value = { ...value }
    this.where = where
  }

  fail(problem: string): never {
    throw new AuditFormatError(this.where, problem)
  }

  private wrong(key: string, expected: string): never {
    throw new AuditFormatError(`${this.where}.${key}`, `expected ${expected}`)
  }

  string(key: string): string {
    const value = this.value[key]
    return typeof value === "string" ? value : this.wrong(key, "a string")
  }

  optionalString(key: string): string | null {
    return this.value[key] === null ? null : this.string(key)
  }

  boolean(key: string): boolean {
    const value = this.value[key]
    return typeof value === "boolean" ? value : this.wrong(key, "true or false")
  }

  optionalBoolean(key: string): boolean | null {
    return this.value[key] === null ? null : this.boolean(key)
  }

  /** The auditor writes most numbers as strings, to keep them exact. */
  number(key: string): number {
    const value = this.value[key]
    const number =
      typeof value === "string" && value.trim() !== "" ? Number(value) : value
    return typeof number === "number" && Number.isFinite(number)
      ? number
      : this.wrong(key, "a number")
  }

  optionalNumber(key: string): number | null {
    return this.value[key] === null ? null : this.number(key)
  }

  object(key: string): Raw {
    return new Raw(this.value[key], `${this.where}.${key}`)
  }

  optionalObject(key: string): Raw | null {
    return this.value[key] === null ? null : this.object(key)
  }

  private array(key: string): unknown[] {
    const value: unknown = this.value[key]
    return Array.isArray(value) ? value : this.wrong(key, "a list")
  }

  objects(key: string): Raw[] {
    return this.array(key).map(
      (item, i) => new Raw(item, `${this.where}.${key}[${i}]`),
    )
  }

  strings(key: string): string[] {
    return this.array(key).map((item) =>
      typeof item === "string" ? item : this.wrong(key, "a list of strings"),
    )
  }
}
