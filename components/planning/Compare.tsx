import { useState, useMemo } from 'react'
import { Paperclip, Plus, Trash2 } from 'lucide-react'
import { scanDeadlines, type DateOrder, type Source } from '@/lib/deadlines'
import { readTextSource, documentLimit } from '@/lib/documents'
import type { ProjectPlan } from '@/lib/types'
import { useLanguage } from '../Language'
const blank = () => ({ name: '', text: '' })
export function Compare({
  plan,
  selected,
  pick,
  demo,
}: {
  demo?: boolean
  plan: ProjectPlan
  selected: string[]
  pick: (task: string, date: string) => void
}) {
  const t = useLanguage()
  const pretty = useMemo(
    () => new Intl.DateTimeFormat(t.language, { dateStyle: 'medium', timeZone: 'UTC' }),
    [t.language],
  )
  const [docs, set] = useState<Source[]>(() =>
    demo
      ? [
          { name: t('Bản yêu cầu'), text: t('Xin phép in ảnh trước ngày {0}.', '2027-03-04') },
          {
            name: t('Biên bản họp'),
            text: t('Dời hạn xin phép in ảnh sang ngày {0}.', '2027-03-06'),
          },
        ]
      : [blank(), blank()],
  )
  const [order, change] = useState<DateOrder>(t.language === 'en' ? 'mdy' : 'dmy')
  const [notice, hint] = useState('')
  const [reading, wait] = useState(false)
  const [current, target] = useState('')
  const [keyword, search] = useState('')
  const candidates = plan.tasks.filter(
    (task) => selected.includes(task.id) && task.status !== 'done',
  )
  const task = candidates.find((task) => task.id === current) ?? candidates[0]
  const year =
    plan.project.startDate.slice(0, 4) === plan.project.endDate.slice(0, 4)
      ? Number(plan.project.startDate.slice(0, 4))
      : undefined
  const data = useMemo(() => scanDeadlines(docs, order, year), [docs, order, year])
  const matches = data.matches.filter(
    (m) =>
      !keyword.trim() || m.quote.toLocaleLowerCase().includes(keyword.toLocaleLowerCase().trim()),
  )
  const conflict =
    new Set(matches.map((m) => m.date)).size > 1 && new Set(matches.map((m) => m.source)).size > 1
  async function add(files: File[]) {
    if (!files.length || reading) return
    const keep = docs.filter((d) => d.text || d.name)
    if (keep.length + files.length > 8) {
      hint(t('Mỗi lần so tối đa 8 tài liệu.'))
      return
    }
    wait(true)
    hint('')
    const messages: string[] = []
    try {
      for (const file of files) {
        try {
          const part = await readTextSource(file)
          keep.push({ name: file.name.slice(0, 256), text: part.text })
          if (part.shortened) messages.push(t('Chỉ đọc phần đầu của {0}.', file.name))
        } catch (e) {
          messages.push(e instanceof Error ? t.message(e.message) : file.name)
        }
      }
      while (keep.length < 2) keep.push(blank())
      set(keep)
      hint(messages.join(' '))
    } finally {
      wait(false)
    }
  }
  function patch(i: number, value: Partial<Source>) {
    set(docs.map((d, n) => (i === n ? { ...d, ...value } : d)))
  }
  return (
    <div className="pa-stack">
      <p>
        {t(
          'Chọn một việc, rồi đối chiếu các ngày nhắc đến trong tài liệu. Tệp được đọc trên thiết bị này.',
        )}
      </p>
      <label className="field">
        <span>{t('Công việc')}</span>
        <select value={task?.id ?? ''} disabled={!task} onChange={(e) => target(e.target.value)}>
          {!task && <option value="">{t('Chọn việc chưa xong')}</option>}
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
        <small>
          {t('Hạn')} · {task?.dueDate ? pretty.format(new Date(task.dueDate)) : '—'}
        </small>
      </label>
      <label
        className="pa-drop"
        onDrop={(e) => {
          e.preventDefault()
          void add([...e.dataTransfer.files])
        }}
        onDragOver={(e) => e.preventDefault()}
      >
        <Paperclip size={16} />
        {reading ? t('Đang tải…') : t('Thêm tài liệu')}
        <small>PDF, DOCX, TXT, MD</small>
        <input
          type="file"
          multiple
          disabled={reading}
          accept=".pdf,.docx,.txt,.md"
          onChange={(e) => {
            void add(Array.from(e.currentTarget.files ?? []))
            e.currentTarget.value = ''
          }}
        />
      </label>
      {!!notice && <div role="status">{notice}</div>}
      {docs.map((d, i) => (
        <div className="pa-source" key={i}>
          <div className="wf-actions">
            <input
              disabled={reading}
              aria-label={t('Tài liệu {0}', i + 1)}
              value={d.name}
              maxLength={256}
              placeholder={t('Tài liệu {0}', i + 1)}
              onChange={(e) => patch(i, { name: e.target.value })}
            />
            {docs.length > 2 && (
              <button
                type="button"
                className="wf-icon"
                disabled={reading}
                aria-label={t('Xóa')}
                onClick={() => set(docs.filter((_, n) => n !== i))}
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
          <textarea
            value={d.text}
            disabled={reading}
            rows={2}
            aria-label={t('Nội dung tài liệu {0}', i + 1)}
            maxLength={documentLimit}
            placeholder={
              i === 0
                ? t('Ví dụ, gửi bản in ngày 05/03/2027.')
                : t('Dán thêm một nguồn để đối chiếu.')
            }
            onChange={(e) => patch(i, { text: e.target.value })}
          />
        </div>
      ))}
      <div className="wf-actions">
        {docs.length < 8 && (
          <button
            type="button"
            className="pt-quiet"
            disabled={reading}
            onClick={() => set([...docs, blank()])}
          >
            <Plus size={14} />
            {t('Thêm nguồn')}
          </button>
        )}
        <select
          value={order}
          aria-label={t('Cách đọc ngày')}
          onChange={(e) => change(e.target.value as DateOrder)}
        >
          <option value="dmy">DD/MM/YYYY</option>
          <option value="mdy">MM/DD/YYYY</option>
        </select>
      </div>
      {!!data.matches.length && (
        <input
          type="search"
          aria-label={t('Tìm nội dung')}
          placeholder={t('Lọc theo cụm từ gần ngày')}
          value={keyword}
          onChange={(e) => search(e.target.value)}
        />
      )}
      {data.needsYear && <p>{t('Dự án qua nhiều năm. Hãy ghi đủ năm cho các ngày còn thiếu.')}</p>}
      {data.truncated && <p>{t('Đang hiện 160 kết quả đầu. Hãy rút ngắn trích đoạn.')}</p>}
      {matches.length ? (
        <div className="pa-stack">
          <strong>
            {conflict
              ? t('Các nguồn ghi ngày khác nhau. Ngày nào là hạn của việc này?')
              : t('Chọn ngày đúng với công việc.')}
          </strong>
          {matches.map(({ date, source, line, quote, ambiguous, raw }) => {
            const outside =
              date < plan.project.startDate ||
              date > plan.project.endDate ||
              (!!task?.startDate && task.startDate > date)
            return (
              <button
                key={[source, line, date].join('_')}
                className="pa-citation"
                type="button"
                disabled={!task || outside || task.dueDate === date}
                onClick={() => pick(task.id, date)}
              >
                <strong>
                  <time dateTime={date}>{pretty.format(new Date(date))}</time>
                  {ambiguous ? ' · ' + raw + ' (' + order.toUpperCase() + ')' : ''}
                </strong>
                <span>
                  {docs[source].name || t('Tài liệu {0}', source + 1)} · {t('Dòng {0}', line)}
                </span>
                <q>{quote}</q>
                {outside && <small>{t('Ngoài lịch dự án hoặc trước ngày bắt đầu việc.')}</small>}
                {task?.dueDate === date && <small>{t('Hạn hiện tại')}</small>}
              </button>
            )
          })}
        </div>
      ) : (
        docs.some((d) => d.text.trim()) && (
          <p>{t('Chưa thấy ngày phù hợp. Thử ghi rõ ngày, tháng và năm.')}</p>
        )
      )}
    </div>
  )
}
