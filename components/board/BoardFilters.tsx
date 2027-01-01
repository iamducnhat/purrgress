import {progressUnits} from '@/lib/subtasks'
import { useDisplay } from '../Display'
import { preferenceError } from '../SettingsPanels'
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
  Pencil,
  ChevronRight,
  LayoutGrid,
  Users,
  UserRound,
  Target,
} from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { ProjectPlan, PlanTask } from '@/lib/types'
import { tintFor } from './overview-data'
import { groupSummary, initials } from './view'
import { ProgressDial } from '../Progress'

const glyphs = [Compass, Flag, Layers, Box, Aperture, Star, Lightbulb, Palette]
function glyphFor(label: string, i: number) {
  if (/^ảnh$|hình ảnh|photo|foto|写真|사진|照片/i.test(label)) return Camera
  if (/lời kể|nội dung|viết|writing|stories|récits|relatos|語り|이야기|口述/i.test(label))
    return PenLine
  if (/ấn phẩm|sách|book|livre|libro|livro|製本|책|成书/i.test(label)) return BookOpen
  return glyphs[i % glyphs.length]
}

type Props = {
  report: (message: string) => void
  plan: ProjectPlan
  tasks: PlanTask[]
  goal: string
  member: string | null
  opened: boolean
  setOpened: (value: boolean) => void
  setGoal: (id: string) => void
  setMember: (id: string | null) => void
  current: import('./ProjectInfo').OverviewTab | null
  contentId: string
  showLoad: () => void
  showInfo: () => void
  edit?: import('../setup/ProjectEditor').EditProject
  overload?: string
  person: string | null
}

export default function BoardFilters({
  report,
  plan,
  tasks,
  goal,
  member,
  opened,
  setOpened,
  setGoal,
  setMember,
  current,
  contentId,
  showLoad,
  showInfo,
  edit,
  overload,
  person,
}: Props) {
  const tr = useLanguage()
  const rail = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const el = rail.current
    const shell = el?.closest('.app-shell')
    if (!el || !shell) return
    const header = shell.querySelector<HTMLElement>('.topbar')
    const footer = shell.querySelector<HTMLElement>('.local-foot')
    // The cloud footer can wrap. A demo has no footer at all. Reserve room
    // for the visible navigation and footer without watching scroll events.
    function measure() {
      el!.style.setProperty('--rail-top', (header?.offsetHeight ?? 68) + 'px')
      el!.style.setProperty('--rail-end', (footer?.offsetHeight ?? 0) + 31 + 'px')
    }
    const observer = new ResizeObserver(measure)
    if (header) observer.observe(header)
    if (footer) observer.observe(footer)
    measure()
    return () => observer.disconnect()
  }, [])
  const { prefs, settings } = useDisplay()
  const [tentative, preview] = useState<boolean>()
  const folded = tentative ?? settings.compactSidebar
  async function toggleRail(event: React.MouseEvent<HTMLButtonElement>) {
    // Preserve multi-line labels' vertical space when only their icon is visible.
    const sidebar = event.currentTarget.closest('aside')
    const heights = [
      ...(sidebar?.querySelectorAll<HTMLElement>('.pt-filter-item,.pt-load-link,.pt-totals') ?? []),
    ].map((el) => [el, el.getBoundingClientRect().height] as const)
    for (const [el, height] of heights) {
      if (folded) el.style.removeProperty('--expanded-height')
      else el.style.setProperty('--expanded-height', height + 'px')
    }
    preview(!folded)
    // Tours and previews must not change the user's normal boards.
    if (!prefs?.project) return
    const result = await prefs
      .save(
        'project',
        { kind: 'layout', value: { ...settings, compactSidebar: !folded } },
        prefs.revision('project'),
      )
      .catch(() => 'failed' as const)
    preview(undefined)
    if (result !== 'ok') report(preferenceError(tr, result))
  }
  const { goals, people } = groupSummary(tasks)
  const done = plan.tasks.filter((t) => t.status === 'done').length
  return (
    <aside
      ref={rail}
      className="pt-sidebar"
      data-folded={folded}
      aria-label={tr('Tiến độ và bộ lọc')}
    >
      <div className="pt-rail-body">
        <section className="pt-totals" aria-label={tr('Tổng quan')}>
          <ProgressDial units={progressUnits(plan.tasks)} done={done} total={plan.tasks.length} />
          <div>
            <h2>
              <span>{tr('Tiến độ dự án')}</span>
              <span>{tr('Tổng quan')}</span>
            </h2>
            <p
              data-digits={Math.min(9, String(done).length + String(plan.tasks.length).length + 1)}
            >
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
          <button
            type="button"
            className="pg-overview-trigger"
            onClick={showInfo}
            aria-controls={contentId}
            aria-pressed={current === 'summary'}
            aria-label={tr('Tổng quan dự án')}
            title={current === 'summary' ? tr('Quay lại bảng việc') : tr('Tổng quan dự án')}
          >
            <ChevronRight size={16} />
          </button>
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
              <Target size={16} />
              {tr('Mục tiêu')}
              {edit && (
                <button
                  type="button"
                  className="pg-pen"
                  onClick={() => edit('goals')}
                  aria-label={tr('Sửa mục tiêu')}
                  title={tr('Sửa mục tiêu')}
                >
                  <Pencil size={13} />
                </button>
              )}
            </h3>
            <div className="pt-filter-rows">
              {[
                { id: '', name: tr('Tất cả') },
                ...(plan.goals.length === 1 && !goal && plan.goals[0].name === plan.project.name
                  ? []
                  : plan.goals),
              ].map((g, index) => {
                const Glyph = glyphFor(g.name, Math.max(0, index - 1))
                const summary = goals.get(g.id)
                return (
                  <button
                    key={g.id}
                    type="button"
                    className="pt-filter-item"
                    aria-pressed={!current && goal === g.id}
                    title={
                      g.name +
                      ' · ' +
                      (g.id
                        ? summary?.total
                          ? summary.done + '/' + summary.total
                          : '—'
                        : tasks.length)
                    }
                    onClick={() => setGoal(goal === g.id ? '' : g.id)}
                  >
                    {!g.id ? (
                      <LayoutGrid size={16} />
                    ) : (
                      <Glyph className="pt-goal-icon" size={16} aria-hidden="true" />
                    )}
                    <span data-user-content={!!g.id||undefined}>{g.name}</span>
                    <small title={g.id ? tr('Đã xong / tổng số việc') : tr('Tổng số việc')}>
                      {g.id
                        ? summary?.total
                          ? summary.done + '/' + summary.total
                          : '—'
                        : tasks.length}
                    </small>
                  </button>
                )
              })}
            </div>
          </section>
          {(!!plan.people.length || edit) && (
            <section>
              <h3 className="pt-section-title">
                <Users size={16} />
                {tr('Thành viên')}
                {edit && (
                  <button
                    type="button"
                    className="pg-pen"
                    onClick={() => edit('team')}
                    aria-label={tr('Sửa thành viên')}
                    title={tr('Sửa thành viên')}
                  >
                    <Pencil size={13} />
                  </button>
                )}
              </h3>
              {!plan.people.length && edit && (
                <button
                  type="button"
                  className="pt-filter-item"
                  onClick={() => edit('newMember')}
                  aria-label={tr('Thêm thành viên')}
                  title={tr('Thêm thành viên')}
                >
                  <UserRound size={16} /> <span>{tr('Thêm thành viên')}</span>
                </button>
              )}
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
                    <span
                      aria-hidden="true"
                      className="pt-avatar" data-user-content
                      data-tint={i % 3}
                      data-person-tone={tintFor(i)}
                    >
                      {initials(p.name)}
                    </span>
                    <span>
                      <span data-user-content>{p.name}</span>
                      {p.id === person ? ' ' + tr('(bạn)') : ''}
                    </span>
                    <small>{people.get(p.id) ?? 0}</small>
                  </button>
                ))}
                {!!plan.people.length && (people.has('') || member === '') && (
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
              {!!plan.people.length && (
                <button
                  className="pt-load-link"
                  title={overload ?? tr('Xem phân bổ thời gian')}
                  type="button"
                  aria-pressed={current === 'workload'}
                  aria-controls={contentId}
                  onClick={showLoad}
                >
                  {overload ? (
                    <>
                      <AlertCircle size={16} /> <span>{overload}</span>
                    </>
                  ) : (
                    <>
                      <ChartNoAxesColumn className="pt-load-icon" size={16} />
                      <span>{tr('Khối lượng')}</span>
                    </>
                  )}
                </button>
              )}
            </section>
          )}
        </div>
      </div>
      <div className="pt-rail-foot">
        <button
          type="button"
          className="pt-fold"
          aria-expanded={!folded}
          aria-label={folded ? tr('Mở rộng thanh bên') : tr('Thu gọn thanh bên')}
          title={folded ? tr('Mở rộng thanh bên') : tr('Thu gọn thanh bên')}
          disabled={!!prefs?.project && (!prefs.ready || prefs.saving || tentative !== undefined)}
          onClick={toggleRail}
        >
          {folded ? (
            <PanelLeftOpen size={18} />
          ) : (
            <>
              <PanelLeftClose size={18} />
              <span>{tr('Thu gọn')}</span>
            </>
          )}
        </button>
      </div>
    </aside>
  )
}
