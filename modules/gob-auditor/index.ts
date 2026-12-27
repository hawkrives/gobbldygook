export { answer, type Answer, isMet, requiredParts } from "./answer.ts"
export { type AreaFile, type AreaIndexEntry, buildIndex } from "./area-index.ts"
export { headline, type Headline } from "./headline.ts"
export {
  type AuditorStudent,
  buildStudent,
  type StoredCourse,
} from "./input.ts"
export {
  type AreaMatch,
  declareAreas,
  matchAreas,
  type Study,
  studyKey,
} from "./match-areas.ts"
export type * from "./message.ts"
export { AuditFormatError } from "./raw.ts"
export { readAudit } from "./read.ts"
export type * from "./types.ts"
