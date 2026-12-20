import { useLanguage } from '@/components/Language'
import {
  AlertCircle,
  Camera,
  BookOpen,
  PenLine,
  Compass,
  Layers,
  Flag,
  Box,
  Aperture,
  Star,
  Lightbulb,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  ChartNoAxesColumn,
  ChevronDown,
  Filter,
  LayoutGrid,
  Users,
  UserRound,
  Target,
} from 'lucide-react'
import { useState } from 'react'
import type { ProjectPlan, PlanTask } from '@/lib/types'
import { groupSummary, initials } from './view'
import { ProgressDial } from '../Progress'

const railKey = 'progress-tracker:compact-sidebar'
const glyphs = [Compass, Flag, Layers, Box, Aperture, Star, Lightbulb, Palette]
function glyphFor(label: string, i: number) {
  if (/^ảnh$|hình ảnh|photo|foto|写真|사진|照片/i.test(label)) return Camera
  if (/lời kể|nội dung|viết|writing|stories|récits|relatos|語り|이야기|口述/i.test(label)) return PenLine
  if (/ấn phẩm|sách|book|livre|libro|livro|製本|책|成书/i.test(label)) return BookOpen
  return glyphs[i % glyphs.length]
}

type Props = {
  plan: ProjectPlan
  tasks: PlanTask[]
  goal: string
  member: string | null
  opened: boolean
  setOpened: (value: boolean) => void
  setGoal: (id: string) => void
  setMember: (id: string | null) => void
  showLoad: () => void
  overload?: string
  person: string | null
}

export default function BoardFilters({
  plan,
  tasks,
  goal,
  member,
  opened,
  setOpened,
  setGoal,
  setMember,
  showLoad,
  overload,
  person,
}: Props) {
  const tr = useLanguage()
  const [folded, setFolded] = useState(() => {
    try {
      return localStorage.getItem(railKey) === '1'
    } catch {
      return false
    }
  })
  function toggleRail(event: React.MouseEvent<HTMLButtonElement>) {
    // Preserve multi-line labels' vertical space when only their icon is visible.
    const sidebar = event.currentTarget.closest('aside')
    const heights = [
      ...(sidebar?.querySelectorAll<HTMLElement>('.pt-filter-item,.pt-load-link,.pt-totals') ?? []),
    ].map((el) => [el, el.getBoundingClientRect().height] as const)
    for (const [el, height] of heights) {
      if (folded) el.style.removeProperty('--expanded-height')
      else el.style.setProperty('--expanded-height', height + 'px')
    }
    setFolded(!folded)
    try {
      localStorage.setItem(railKey, folded ? '0' : '1')
    } catch {
      /* The toggle still works for this session. */
    }
  }
  const { goals, people } = groupSummary(tasks)
  const done = plan.tasks.filter((t) => t.status === 'done').length
  return (
    <aside className="pt-sidebar" data-folded={folded} aria-label={tr('Tiến độ và bộ lọc')}>
      <div className="pt-rail-body">
        <section className="pt-totals" aria-label={tr('Tổng quan')}>
          <ProgressDial done={done} total={plan.tasks.length} />
          <div>
            <h2>{tr('Tiến độ dự án')}</h2>
            <p data-digits={Math.min(9, String(done).length + String(plan.tasks.length).length + 1)}>
              <strong>{plan.tasks.length ? done + '/' + plan.tasks.length : '0'}</strong>{' '}
              <span>
                {plan.tasks.length === 0
                  ? tr('công việc')
                  : plan.tasks.length === 1
                    ? tr('việc hoàn tất')
                    : tr('việc đã xong')}
              </span>
            </p>
          </div>
        </section>
        <button
          type="button"
          aria-expanded={opened}
          className="pt-filter-toggle"
          onClick={() => setOpened(!opened)}
        >
          <Filter size={15} />
          {tr('Mục tiêu và thành viên')}
          {member !== null || goal ? ' •' : ''}
          <ChevronDown size={15} />
        </button>
        <div className="pt-filters" data-open={opened}>
          <section>
            <h3 className="pt-section-title">
              <Target size={15} />
              {tr('Mục tiêu')}
            </h3>
            <div className="pt-filter-rows">
              {[{ id: '', name: tr('Tất cả') }, ...plan.goals].map((g, index) => {
                const Glyph = glyphFor(g.name, Math.max(0, index - 1))
                const summary = goals.get(g.id)
                return (
                  <button
                    key={g.id}
                    type="button"
                    className="pt-filter-item"
                    aria-pressed={goal === g.id}
                    title={
                      g.name +
                      ' · ' +
                      (g.id ? (summary?.total ? summary.done + '/' + summary.total : '—') : tasks.length)
                    }
                    onClick={() => setGoal(goal === g.id ? '' : g.id)}
                  >
                    {!g.id ? (
                      <LayoutGrid size={15} />
                    ) : (
                      <Glyph className="pt-goal-icon" size={16} aria-hidden="true" />
                    )}
                    <span>{g.name}</span>
                    <small title={g.id ? tr('Đã xong / tổng số việc') : tr('Tổng số việc')}>
                      {g.id ? (summary?.total ? summary.done + '/' + summary.total : '—') : tasks.length}
                    </small>
                  </button>
                )
              })}
            </div>
          </section>
          {!!plan.people.length && (
            <section>
              <h3 className="pt-section-title">
                <Users size={15} />
                {tr('Thành viên')}
              </h3>
              <div className="pt-filter-rows">
                {plan.people.map((p, i) => (
                  <button
                    type="button"
                    className="pt-filter-item"
                    key={p.id}
                    aria-pressed={member === p.id}
                    title={p.name + ' · ' + p.role}
                    onClick={() => setMember(member === p.id ? null : p.id)}
                  >
                    <span aria-hidden="true" className="pt-avatar" data-tint={i % 3}>
                      {initials(p.name)}
                    </span>
                    <span>
                      {p.name}
                      {p.id === person ? ' ' + tr('(bạn)') : ''}
                    </span>
                    <small>{people.get(p.id) ?? 0}</small>
                  </button>
                ))}
                {(people.has('') || member === '') && (
                  <button
                    type="button"
                    className="pt-filter-item"
                    title={tr('Chưa phân công')}
                    aria-pressed={member === ''}
                    onClick={() => setMember(member === '' ? null : '')}
                  >
                    <UserRound size={15} />
                    <span>{tr('Chưa phân công')}</span>
                    <small>{people.get('') ?? 0}</small>
                  </button>
                )}
              </div>
              <button
                className="pt-load-link"
                title={overload ?? tr('Xem phân bổ thời gian')}
                type="button"
                aria-haspopup="dialog"
                onClick={showLoad}
              >
                {overload ? (
                  <>
                    <AlertCircle size={14} /> <span>{overload}</span>
                  </>
                ) : (
                  <>
                    <ChartNoAxesColumn className="pt-load-icon" size={17} />
                    <span>{tr('Xem phân bổ thời gian')}</span>
                  </>
                )}
              </button>
            </section>
          )}
        </div>
        <div className="pt-rail-foot">
          <button
            type="button"
            className="pt-fold"
            aria-expanded={!folded}
            aria-label={folded ? tr('Mở rộng thanh bên') : tr('Thu gọn thanh bên')}
            title={folded ? tr('Mở rộng thanh bên') : tr('Thu gọn thanh bên')}
            onClick={toggleRail}
          >
            {folded ? (
              <PanelLeftOpen size={17} />
            ) : (
              <>
                <PanelLeftClose size={17} />
                <span>{tr('Thu gọn')}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </aside>
  )
}
