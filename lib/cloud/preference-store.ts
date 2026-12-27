import {
  scopedWrite,
  type Preferences,
  type Personal,
  type Result,
  type Scope,
  type Author,
} from '../preferences.ts'

type Invoke = (name: 'preferences' | 'save_preferences', body: object) => Promise<Preferences>
type Snapshot = { profile?: Preferences; projectId?: string; offline?: boolean; writing?: boolean }

// One instance per authenticated identity. A late response for the previous
// page or identity must never change the next person's screen.
export class PreferenceStore {
  private state: Snapshot = {}
  private listeners = new Set<() => void>()
  private active = false
  private seq = 0
  private busy = false
  private pending = false
  private project?: string
  private invoke: Invoke
  private userId: string
  private seed: () => Personal
  private notify: () => void
  constructor(userId: string, invoke: Invoke, seed: () => Personal, notify: () => void) {
    this.userId = userId
    this.invoke = invoke
    this.seed = seed
    this.notify = notify
  }
  subscribe = (l: () => void) => {
    this.listeners.add(l)
    return () => {
      this.listeners.delete(l)
    }
  }
  snapshot = () => this.state
  private set(next: Snapshot) {
    this.state = next
    for (const l of this.listeners) l()
  }
  connect(projectId?: string) {
    this.active = true
    this.project = projectId
    void this.refresh()
    return () => {
      this.active = false
      this.seq++
    }
  }
  refresh = async () => {
    if (!this.active) return
    if (this.busy) {
      this.pending = true
      return
    }
    const generation = ++this.seq
    const here = () => this.active && this.seq === generation
    const projectId = this.project
    const read = () =>
      this.invoke('preferences', { userId: this.userId, ...(projectId ? { projectId } : {}) })
    try {
      let profile = await read()
      if (!here()) return
      if (profile.account.revision === 0) {
        // First login is the only time a browser may supply defaults automatically.
        // Two devices racing here use the first committed copy.
        try {
          profile = await this.invoke(
            'save_preferences',
            scopedWrite(this.userId, projectId, profile, 'account', this.seed()),
          )
          this.notify()
        } catch (error) {
          if (!(error instanceof Error) || error.message !== 'stale_preferences') throw error
          if (!here()) return
          profile = await read()
        }
      }
      if (!here()) return
      if (!profile.account.revision || !profile.author || !profile.project) throw Error('invalid')
      if (
        this.state.projectId === projectId &&
        !this.state.offline &&
        !this.state.writing &&
        JSON.stringify(this.state.profile) === JSON.stringify(profile)
      )
        return
      this.set({ projectId, profile })
    } catch {
      if (here()) this.set({ ...this.state, offline: true, writing: false })
    }
  }
  async save(
    expected: Preferences,
    projectId: string | undefined,
    scope: Scope | 'author',
    values: Personal | Pick<Author, 'name' | 'bio'>,
  ): Promise<Result> {
    if (this.busy) return 'busy'
    if (
      !this.active ||
      this.project !== projectId ||
      this.state.projectId !== projectId ||
      !this.state.profile ||
      this.state.profile[scope].revision !== expected[scope].revision ||
      (scope === 'project' && this.state.profile.account.revision !== expected.account.revision)
    )
      return 'stale'
    const generation = ++this.seq
    this.busy = true
    this.set({ ...this.state, writing: true })
    try {
      const result = await this.invoke(
        'save_preferences',
        scopedWrite(this.userId, projectId, expected, scope, values),
      )
      if (result[scope].revision !== expected[scope].revision + 1) throw Error('invalid_response')
      this.notify()
      if (generation !== this.seq || !this.active) return 'stale'
      this.set({ projectId, profile: result })
      return 'ok'
    } catch (error) {
      if (error instanceof Error && error.message === 'invalid_author') return 'invalid_author'
      this.pending = true
      return error instanceof Error &&
        ['stale_preferences', 'unauthorized', 'forbidden'].includes(error.message)
        ? 'stale'
        : 'offline'
    } finally {
      this.busy = false
      if (this.state.writing) this.set({ ...this.state, writing: false })
      if (this.pending) {
        this.pending = false
        void this.refresh()
      }
    }
  }
}
