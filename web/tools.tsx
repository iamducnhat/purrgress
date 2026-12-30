import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { RotateCcw } from 'lucide-react'
import { starter, toolIds, type ToolId } from '../lib/tool-plans.ts'
import { type Context } from './tools/common'
import { Calendar } from './tools/calendar'
import { Lists } from './tools/lists'
import { People } from './tools/people'
import { Matrix } from './tools/matrix'
import { Deadlines } from './tools/deadlines'

function Workbench(props: Context) {
  const { id, lang } = props
  const [plan, update] = useState(() => starter(id, lang))
  const editor = { ...props, plan, update }
  switch (id) {
    case 'workload-calculator':
    case 'group-contribution-tracker':
      return <People {...editor} />
    case 'deadline-simulator':
      return <Deadlines {...editor} />
    case 'eisenhower-matrix':
      return <Matrix {...editor} />
    case 'ai-project-planner':
    case 'markdown-to-project':
      return <Lists {...props} />
    default:
      return <Calendar {...editor} />
  }
}
function Tool(props: Context) {
  const { id, t } = props
  const [version, restart] = useState(0)
  const example = id !== 'ai-project-planner' && id !== 'markdown-to-project'
  return (
    <>
      <div className="tool-top">
        <small>
          {example
            ? t(
                'Editable example. Use your own details before saving.',
                'Ví dụ có thể sửa. Thay bằng thông tin của bạn trước khi lưu.',
              )
            : t('You can try this without an account.', 'Bạn có thể dùng thử mà không cần tài khoản.')}
        </small>
        <button
          className="link-button"
          onClick={() => {
            if (
              confirm(
                t(
                  'Start over? This will clear your unsaved edits here.',
                  'Làm lại từ đầu và bỏ các thay đổi chưa lưu tại đây?',
                ),
              )
            )
              restart(version + 1)
          }}
        >
          <RotateCcw size={15} />
          {t('Start over', 'Làm lại')}
        </button>
      </div>
      <a className="tool-jump" href="#result">
        {t('See results', 'Xem kết quả')} ↓
      </a>
      <Workbench key={version} {...props} />
    </>
  )
}
const root = document.getElementById('tool')
const id = root?.dataset.id as ToolId
if (root && toolIds.includes(id)) {
  const lang = document.documentElement.lang === 'vi' ? 'vi' : 'en'
  const home = root.dataset.root + '?lang=' + lang
  createRoot(root).render(
    <Tool id={id} lang={lang} home={home} t={(en, vi) => (lang === 'vi' ? vi : en)} />,
  )
}
