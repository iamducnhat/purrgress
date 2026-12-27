import type { Language } from './languages'

export type Cadence = 'week' | 'sprint' | 'month' | 'phase' | 'custom'
export type TaskStatus = 'todo' | 'in_progress' | 'done'
export type Priority = 'P0' | 'P1' | 'P2' | number
export type Urgency = 'urgent' | 'later'

export type PlanPerson = {
  id: string
  name: string
  role: string
  capacityMinutesPerWeek: number | null
}

export type PlanPeriod = {
  id: string
  label: string
  startDate: string
  endDate: string
}

export type PlanGoal = {
  id: string
  name: string
  successCriteria: string
}

export type PlanTaskIO = { title: string; details: string }

export type Subtask = {
  id: string
  title: string
  kind: 'check' | 'slider' | 'choice'
  options?: [string, string]
  weight?: number
  minutes?: number
  steps: number
  value: number
  group?: string
  unit?: string
}

// Workflow nodes reference normal task controls. A control has one value and at
// most one owner, even when another chain waits for its result.
export type Chain = { id: string; title: string }
export type WorkflowNode = {
  id: string
  chainId: string
  title: string
  instructions: string
  input?: string
  output?: string
  criteria?: string
  dependsOn: string[]
  partIds: string[]
  when?: { step: string; answer: 1 | 2 }
}
export type Workflow = { title: string; chains: Chain[]; nodes: WorkflowNode[] }
export type Procedure = { workflow: Workflow; subtasks: Subtask[] }

export type PlanTask = {
  startDate?: string
  workflow?: Workflow
  repeat?: 'daily' | 'weekly'
  subtasks?: Subtask[]
  id: string
  title: string
  description: string
  periodId: string
  goalId: string
  priority: Priority
  urgency?: Urgency
  status: TaskStatus
  assigneeIds: string[]
  dependsOn: string[]
  inputs: PlanTaskIO[]
  outputs: PlanTaskIO[]
  definitionOfDone: string
  dueDate: string | null
  effortMinutes: number | null
}

export type PlanMilestone = {
  id: string
  periodId: string
  name: string
  criteria: string
  dueDate: string | null
  taskIds: string[]
}

export type ProjectPlan = {
  schemaVersion: '1.0' | '1.1' | '1.2' | '1.3' | '1.4'
  project: {
    name: string
    objective: string
    successCriteria: string[]
    language: Language
    timeZone: string
    startDate: string
    endDate: string
    cadence: Cadence
  }
  periods: PlanPeriod[]
  people: PlanPerson[]
  goals: PlanGoal[]
  milestones: PlanMilestone[]
  tasks: PlanTask[]
}

export type PlanIssue = {
  code: string
  path: string
  message: string
  severity: 'error' | 'warning'
}

export type ValidationResult = {
  plan: ProjectPlan | null
  issues: PlanIssue[]
}

export type CreationContext = {
  documents: string
  constraints: string
}
