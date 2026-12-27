import { useLanguage } from '@/components/Language'
import DurationField from '../DurationField'
import { Plus, Target, UsersRound } from 'lucide-react'
import { initials } from '../board/view'
import { blankMember, type Brief } from '@/lib/intake'

export default function Groups({
  brief,
  patch,
}: {
  brief: Brief
  patch: (data: Partial<Brief>) => void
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
        <p>
          {people.length
            ? tr(
                'Ghi tên và vai trò của từng người. Sau khi tạo dự án, bạn có thể mời họ nhận vai trò trên bảng.',
              )
            : tr('Bạn làm một mình? Cứ để trống phần này.')}
        </p>
      </div>
      {people.map((person, i) => (
        <div key={person.id} className="repeat-item pt-person-editor" data-editor-id={person.id}>
          <div className="item-heading">
            <h3>
              <span className="pt-avatar" data-tint={i % 3}>
                {initials(person.name) || i + 1}
              </span>{' '}
              {tr('Thành viên {0}', i + 1)}{' '}
            </h3>
            <button
              className="text-action"
              type="button"
              onClick={() => patch({ people: people.filter((_, j) => j !== i) })}
            >
              {tr('Bỏ thành viên')}
            </button>
          </div>
          <div className="form-pair">
            <label className="field">
              {tr('Tên hiển thị')}
              <input
                maxLength={160}
                required
                placeholder="An"
                value={person.name}
                onChange={(e) =>
                  patch({
                    people: people.map((p, j) => (j === i ? { ...p, name: e.target.value } : p)),
                  })
                }
              />
            </label>
            <label className="field">
              {tr('Vai trò công việc')}
              <input
                maxLength={160}
                required
                placeholder={tr('Biên tập')}
                value={person.role}
                onChange={(e) =>
                  patch({
                    people: people.map((p, j) => (j === i ? { ...p, role: e.target.value } : p)),
                  })
                }
              />
            </label>
          </div>
          <DurationField
            label={tr('Thời gian mỗi tuần')}
            limit={10080}
            value={person.capacityMinutesPerWeek}
            onChange={(value) =>
              patch({
                people: people.map((p, j) =>
                  j === i ? { ...p, capacityMinutesPerWeek: value } : p,
                ),
              })
            }
          />
          {person.capacityMinutesPerWeek === 0 && (
            <span className="pt-hint">
              {tr('AI sẽ không giao việc cho người có 0 giờ mỗi tuần.')}
            </span>
          )}
        </div>
      ))}
      <button
        className="pt-quiet pt-add-line"
        type="button"
        disabled={people.length >= 200}
        onClick={() =>
          patch({
            people: [...people, blankMember()],
          })
        }
      >
        <Plus size={16} />
        {tr('Thêm thành viên')}
      </button>
      <div className="pt-group-title pt-separated" data-editor-area="goals" tabIndex={-1}>
        <h2>
          <Target size={18} />
          {tr('Mục tiêu')}
        </h2>
        <p>
          {goals.length
            ? tr('Bảng sẽ theo dõi tiến độ của từng mục tiêu.')
            : tr(
                'Bạn có thể theo dõi riêng từng phần, chẳng hạn nội dung và thiết kế. Để nguyên nếu cả dự án có chung một mục tiêu.',
              )}
        </p>
      </div>
      {goals.map((goal, i) => (
        <div className="repeat-item" key={goal.id} data-editor-id={goal.id}>
          <div className="item-heading">
            <h3>{tr('Mục tiêu {0}', i + 1)}</h3>
            <button
              className="text-action"
              type="button"
              onClick={() => patch({ goals: goals.filter((_, j) => j !== i) })}
            >
              {tr('Bỏ mục tiêu')}
            </button>
          </div>
          <label className="field">
            {tr('Tên mục tiêu')}
            <input
              required
              maxLength={160}
              placeholder={tr('Nội dung')}
              value={goal.name}
              onChange={(e) =>
                patch({
                  goals: goals.map((g, j) => (j === i ? { ...g, name: e.target.value } : g)),
                })
              }
            />
          </label>
          <label className="field">
            {tr('Điều kiện đạt')}
            <input
              required
              maxLength={1000}
              placeholder={tr('Bài đã qua biên tập và được duyệt.')}
              value={goal.successCriteria}
              onChange={(e) =>
                patch({
                  goals: goals.map((g, j) =>
                    j === i ? { ...g, successCriteria: e.target.value } : g,
                  ),
                })
              }
            />
          </label>
        </div>
      ))}
      <button
        className="pt-quiet pt-add-line"
        type="button"
        disabled={goals.length >= 100}
        onClick={() =>
          patch({
            goals: [
              ...goals,
              { id: 'g-' + crypto.randomUUID().slice(0, 12), name: '', successCriteria: '' },
            ],
          })
        }
      >
        <Plus size={16} />
        {goals.length ? tr('Thêm mục tiêu') : tr('Chia mục tiêu riêng')}
      </button>
    </>
  )
}
