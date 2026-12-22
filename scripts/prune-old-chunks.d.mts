// scripts/prune-old-chunks.d.mts
/**
 * Типы для scripts/prune-old-chunks.mjs — нужны, чтобы tests/prune-old-chunks.test.ts
 * проходил `nuxt typecheck` (tsconfig включает все .ts, allowJs выключен).
 * ⚠️ В этом комментарии нельзя писать glob-шаблоны через звёздочку-слэш: они
 * закрывают блочный комментарий (TS1109 «Expression expected»).
 */
export const AREA_PREFIXES: string[]

export interface GraceMap {
  [area: string]: number
}

export interface PrunePlan {
  kept: string[]
  toDelete: string[]
  toMark: string[]
  restored: string[]
  nextMarks: Record<string, string>
}

export function buildGraceMap(options?: {
  uiGraceDays?: number | string
  srvGraceHours?: number | string
}): GraceMap

export function computePrunePlan(params: {
  keep: Iterable<string>
  files: Iterable<string>
  marks?: Record<string, string>
  now: number
  graceMap: GraceMap
}): PrunePlan
