import { useEffect, useRef, useState } from 'react'
import { fetchBoard, cloudMessage, type SharedBoard } from '@/lib/cloud/client'
import type { Entry } from '@/lib/library'
import type { Cloud } from '@/lib/cloud/use-cloud'
import { useLanguage } from '../Language'
export type Destination = SharedBoard | Entry
export type Boards = { entries: Entry[]; cloud: Cloud }
export function ChooseBoard({
  entries,
  cloud,
  choose,
  empty,
  locked = false,
  pending,
  selected,
}: {
  pending?: (busy: boolean) => void
  selected?: Destination
  choose: (item?: Destination) => void
  empty: string
  locked?: boolean
} & Boards) {
  const t = useLanguage()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const sequence = useRef(0)
  useEffect(()=>()=>{sequence.current++},[])
  const projects =
    cloud.info?.projects.filter((p) => !p.archived && ['owner', 'editor'].includes(p.role)) ?? []
  async function select(key: string) {
    const tick = ++sequence.current
    setError('')
    choose()
    setLoading(key.startsWith('cloud/'))
    pending?.(key.startsWith('cloud/'))
    if (!key) return
    if (key.startsWith('local/')) {
      choose(entries.find((e) => e.id === key.slice(6)))
      return
    }
    try {
      const board = await fetchBoard('get', { id: key.slice(6) })
      if (tick === sequence.current) {
        if (board.archived || !['owner', 'editor'].includes(board.role)) throw Error('forbidden')
        choose(board)
        pending?.(false)
      }
    } catch (e) {
      if (tick === sequence.current) {
        pending?.(false)
        setError(t.message(cloudMessage(e)))
      }
    } finally {
      if (tick === sequence.current) setLoading(false)
    }
  }
  return (
    <label className="field">
      <span>{t('Dự án')}</span>
      <select disabled={locked} onChange={(e) => void select(e.target.value)} data-user-content={!!selected||undefined} defaultValue={selected?('role' in selected?'cloud/':'local/')+selected.id:''}>
        <option value="">{empty}</option>
        {!!entries.length && (
          <optgroup label={t('Trên máy này')}>
            {entries.map((e) => (
              <option key={e.id} value={'local/' + e.id}>
                {e.plan.project.name}
              </option>
            ))}
          </optgroup>
        )}
        {!!projects.length && (
          <optgroup label={t('Tài khoản')}>
            {projects.map((e) => (
              <option key={e.id} value={'cloud/' + e.id}>
                {e.name}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      {loading && <small role="status">{t('Đang mở dự án…')}</small>}
      {error && <small role="alert">{error}</small>}
    </label>
  )
}
