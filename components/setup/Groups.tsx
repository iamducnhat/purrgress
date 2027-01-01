import { useLanguage } from '@/components/Language'
import DurationField from '../DurationField'
import { Target, UsersRound } from 'lucide-react'
import { initials } from '../board/view'
import { blankMember, type Brief } from '@/lib/intake'
import { duration } from '@/lib/duration'
import type { ProjectTarget } from './ProjectEditor'
import EntryList from './EntryList'

export default function Groups({
  brief,
  patch,
  target,
}: {
  brief: Brief
  patch: (data: Partial<Brief>) => void
  target?: ProjectTarget
}) {
  const tr = useLanguage()
  const { people, goals } = brief
  return (
    <>
      <div className="pt-group-title" data-editor-area="team" tabIndex={-1}>
        <h2>
          <UsersRound size={18} />
          {tr('Người tham gia')}
        </h2>
      </div>
      <EntryList
        items={people}
        set={(people) => patch({ people })}
        initial={
          target?.area === 'newMember'
            ? 'new'
            : target?.area === 'team' && target.id
              ? { id: target.id }
              : undefined
        }
        label={(i) => tr('Thành viên {0}', i + 1)}
        add={{ label: tr('Thêm thành viên'), create: blankMember, limit: 200 }}
        remove={tr('Bỏ thành viên')}
        name={(p) => p.name}
        leading={(p, i) => (
          <span className="pt-avatar" data-user-content data-tint={i % 3}>
            {initials(p.name) || i + 1}
          </span>
        )}
        detail={(p) => (
          <small>
            <span data-user-content>{p.role}</span>
            {p.capacityMinutesPerWeek !== null && (
              <> · {tr('{0}/tuần', duration(p.capacityMinutesPerWeek, tr.language))}</>
            )}
          </small>
        )}
      >
        {(p, update) => (
          <>
            <label className="field">
              {tr('Tên hiển thị')}
              <input
                data-start-focus
                maxLength={160}
                required
                placeholder="An"
                value={p.name}
                onChange={(e) => update({ name: e.target.value })}
              />
            </label>
            <label className="field">
              {tr('Vai trò')}
              <input
                maxLength={160}
                required
                placeholder={tr('Biên tập')}
                value={p.role}
                onChange={(e) => update({ role: e.target.value })}
              />
            </label>
            <DurationField
              label={tr('Thời gian mỗi tuần')}
              limit={10080}
              value={p.capacityMinutesPerWeek}
              onChange={(value) => update({ capacityMinutesPerWeek: value })}
            />
            {p.capacityMinutesPerWeek === 0 && (
              <span className="pt-hint">
                {tr('AI sẽ không giao việc cho người có 0 giờ mỗi tuần.')}
              </span>
            )}
          </>
        )}
      </EntryList>
      <div className="pt-group-title pt-separated" data-editor-area="goals" tabIndex={-1}>
        <h2>
          <Target size={18} />
          {tr('Mục tiêu')}
        </h2>
      </div>
      <EntryList
        items={goals}
        set={(goals) => patch({ goals })}
        initial={target?.area === 'goals' && target.id ? { id: target.id } : undefined}
        label={(i) => tr('Mục tiêu {0}', i + 1)}
        add={{
          label: goals.length ? tr('Thêm mục tiêu') : tr('Chia mục tiêu riêng'),
          limit: 100,
          create: () => ({
            id: 'g-' + crypto.randomUUID().slice(0, 12),
            name: '',
            successCriteria: '',
          }),
        }}
        remove={tr('Bỏ mục tiêu')}
        name={(g) => g.name}
        detail={(g) => <small data-user-content>{g.successCriteria}</small>}
      >
        {(g, update) => (
          <>
            <label className="field">
              {tr('Tên mục tiêu')}
              <input
                data-start-focus
                required
                maxLength={160}
                placeholder={tr('Nội dung')}
                value={g.name}
                onChange={(e) => update({ name: e.target.value })}
              />
            </label>
            <label className="field">
              {tr('Điều kiện đạt')}
              <textarea
                rows={3}
                required
                maxLength={1000}
                placeholder={tr('Bài đã qua biên tập và được duyệt.')}
                value={g.successCriteria}
                onChange={(e) => update({ successCriteria: e.target.value })}
              />
            </label>
          </>
        )}
      </EntryList>
    </>
  )
}
