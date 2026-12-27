import { useState, useRef } from 'react'
import { GitFork, Undo2 } from 'lucide-react'
import { appendToProject } from '@/lib/compose'
import type { Template } from '@/lib/templates'
import { useLanguage } from '../Language'
import { TaskScope, useScopeFilters } from '../planning/TaskScope'
import { FlowPicker } from '../workflow/TaskProcedure'

type Draft = Template & { kind: 'project' }

export function ProjectFlows({ doc, change }: { doc: Draft; change: (next: Template) => void }) {
  const t = useLanguage()
  const [open, show] = useState(false)
  const nextAction = useRef<HTMLButtonElement>(null)
  function returnToEditor() {
    show(false)
    requestAnimationFrame(() => {
      const button = nextAction.current
      button?.focus({ preventScroll: true })
      button?.parentElement?.scrollIntoView({ block: 'nearest' })
    })
  }
  const [last, note] = useState<{ before: Draft; after: Draft; message: string }>()
  // Only roll back this addition if the user hasn't since edited a task or
  // variable. Edits to the name, description and access always survive.
  const reversible = last && doc.plan === last.after.plan && doc.fields === last.after.fields
  if (!open)
    return (
      <div className="hub-layers">
        {last && last.after.plan === doc.plan && (
          <div className="wf-actions" role="status">
            <span>{last.message}</span>
            {reversible && (
              <button
                type="button"
                className="pt-link"
                onClick={() => {
                  change({ ...doc, plan: last.before.plan, fields: last.before.fields })
                  note(undefined)
                }}
              >
                <Undo2 size={15} />
                {t('Hoàn tác')}
              </button>
            )}
          </div>
        )}
        <button ref={nextAction} className="pt-ghost" type="button" onClick={() => show(true)}>
          <GitFork size={16} />
          {t('Gắn quy trình vào việc trong mẫu')}
        </button>
      </div>
    )
  return (
    <SelectFlows
      doc={doc}
      close={returnToEditor}
      apply={(next, message) => {
        note({ before: doc, after: next, message })
        change(next)
        returnToEditor()
      }}
    />
  )
}

function SelectFlows({
  doc,
  close,
  apply,
}: {
  doc: Draft
  close: () => void
  apply: (next: Draft, message: string) => void
}) {
  const t = useLanguage()
  const filters = useScopeFilters(true)
  const [scope, pick] = useState<string[]>([])
  const [error, warn] = useState('')
  function include(flow: Template) {
    try {
      const { template, shared, renamed } = appendToProject(doc, flow, scope)
      apply(
        template,
        [
          t('Đã thêm “{0}” vào {1} việc.', flow.name, scope.length),
          shared.length ? t('Biến dùng chung') + ' · ' + shared.join(', ') : '',
          ...Array.from(renamed, ([old, key]) => old + ' → ' + key),
        ]
          .filter(Boolean)
          .join(' '),
      )
    } catch (e) {
      warn(
        e instanceof Error && e.message === 'size_limit'
          ? t('Mẫu đã chạm giới hạn. Hãy chọn ít việc hơn hoặc bớt biến.')
          : t('Không thể thêm các bước này. Kiểm tra số nhánh và số việc con.'),
      )
    }
  }
  return (
    <div className="hub-layers pa-main">
      <div className="hub-between">
        <strong>{t('Gắn quy trình vào việc trong mẫu')}</strong>
        <button type="button" className="pt-quiet" onClick={close}>
          {t('Hủy')}
        </button>
      </div>
      <p>
        {t(
          'Chọn một vài việc hoặc cả kỳ. Mỗi lần tạo dự án, bạn điền biến một lần rồi theo dõi từng việc riêng.',
        )}
      </p>
      <TaskScope
        first={doc.plan}
        scope={scope}
        filters={filters}
        pick={(ids) => {
          pick(ids)
          warn('')
        }}
        inTemplate
      />
      {scope.length > 0 && (
        <FlowPicker
          include={include}
          applyText={t('Thêm vào mẫu') + ' · ' + t('{0} việc', scope.length)}
        />
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
