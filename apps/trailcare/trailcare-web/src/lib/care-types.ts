import { CareType, CreateTrailReportDtoWorkTypesItem, TrailCondition } from '@plusone/trailcare-api-client'

export const TRAIL_CONDITION_LABEL: Record<TrailCondition, string> = {
  [TrailCondition.CLEAR]: 'Frei',
  [TrailCondition.PASSABLE_OBSTRUCTION]: 'Passierbar',
  [TrailCondition.DANGEROUS_OBSTRUCTION]: 'Gefährlich oder blockiert',
}

export const TRAIL_CONDITIONS = [
  TrailCondition.CLEAR,
  TrailCondition.PASSABLE_OBSTRUCTION,
  TrailCondition.DANGEROUS_OBSTRUCTION,
] as const

export const TRAIL_CONDITION_DESCRIPTION: Record<TrailCondition, string> = {
  [TrailCondition.CLEAR]: 'Kein akutes Hindernis; die Ampel altert wieder nach den Fegeschwellen.',
  [TrailCondition.PASSABLE_OBSTRUCTION]: 'Ein kleines Hindernis ist vorhanden, aber sicher passierbar.',
  [TrailCondition.DANGEROUS_OBSTRUCTION]: 'Ein gefährliches oder blockierendes Hindernis ist vorhanden.',
}

export const TRAIL_REPORT_WORK_TYPES: Array<{ type: CreateTrailReportDtoWorkTypesItem; label: string }> = [
  { type: CreateTrailReportDtoWorkTypesItem.SWEPT, label: 'Gefegt' },
  { type: CreateTrailReportDtoWorkTypesItem.CUT_BACK, label: 'Freigeschnitten' },
  { type: CreateTrailReportDtoWorkTypesItem.REPAIR, label: 'Repariert' },
  { type: CreateTrailReportDtoWorkTypesItem.INSPECTION, label: 'Kontrolliert' },
]

export const CARE_TYPE_LABEL: Record<CareType, string> = {
  [CareType.SWEPT]: 'Gefegt',
  [CareType.CUT_BACK]: 'Freigeschnitten',
  [CareType.REPAIR]: 'Repariert',
  [CareType.INSPECTION]: 'Kontrolliert',
  [CareType.FALLEN_TREE]: 'Baum im Trail',
  [CareType.BRANCH_IN_TRAIL]: 'Ast im Trail',
}

/** Wording for the confirmation toast, e.g. "Gefegt eingetragen: Klabuster" */
export const CARE_TYPE_DONE: Record<CareType, string> = {
  [CareType.SWEPT]: 'Gefegt eingetragen',
  [CareType.CUT_BACK]: 'Freischneiden eingetragen',
  [CareType.REPAIR]: 'Reparatur eingetragen',
  [CareType.INSPECTION]: 'Kontrolle eingetragen',
  [CareType.FALLEN_TREE]: 'Baum im Trail gemeldet',
  [CareType.BRANCH_IN_TRAIL]: 'Ast im Trail gemeldet',
}

export const CARE_TYPE_DESCRIPTION: Partial<Record<CareType, string>> = {
  [CareType.INSPECTION]: 'Setzt die Ampel auf Grün und bestätigt, dass der Trail kontrolliert wurde.',
  [CareType.FALLEN_TREE]:
    'Rot: Ein umgestürzter Baum blockiert den Trail oder braucht Werkzeug zum Entfernen. Die Ampel wechselt nach einer passenden Arbeit oder Kontrolle wieder auf Grün.',
  [CareType.BRANCH_IN_TRAIL]:
    'Gelb: Ein Ast, den mehrere Personen bewegen könnten, der sich aber gerade nicht allein beseitigen lässt. Die Ampel wechselt nach einer passenden Arbeit oder Kontrolle wieder auf Grün.',
}

export const CARE_TYPES: Array<CareType> = [
  CareType.SWEPT,
  CareType.CUT_BACK,
  CareType.REPAIR,
  CareType.INSPECTION,
  CareType.FALLEN_TREE,
  CareType.BRANCH_IN_TRAIL,
]
