import { useState, useRef, useLayoutEffect } from 'react'
import {
  Check,
  ChevronDown,
  ChevronRight,
  CornerDownRight,
  LockKeyhole,
  Workflow as Route,
} from 'lucide-react'
import { inspectFlow } from '@/lib/workflow'
import { metrics } from '@/lib/subtasks'
import type { Procedure } from '@/lib/types'
import { useLanguage } from '../Language'
import Tracking from '../board/Tracking'

type Props = Procedure & {
  locked?: boolean
  pending?: boolean
  onProgress?: (id: string, value: number) => void
  compact?: boolean
  parentTitle?: string
  countPartId?: string
}
export function Steps({
  workflow,
  subtasks,
  locked = false,
  pending = false,
  onProgress,
  compact = false,
  parentTitle,
  countPartId,
}: Props) {
  const t = useLanguage()
  const state = inspectFlow(workflow, subtasks)
  const requested = countPartId ? workflow.nodes.find(node => node.partIds.includes(countPartId)) : undefined
  const [expanded, expand] = useState<Record<string, boolean>>(() =>
    requested ? { [requested.id]: true } : {},
  )
  const preview = compact && !onProgress
  const one = workflow.chains.length === 1 ? workflow.chains[0] : null
  const heading =
    workflow.title !== parentTitle
      ? workflow.title
      : preview
        ? t('Xem trước')
        : one && one.title !== parentTitle && one.title !== t('Nhánh {0}', 1)
          ? one.title
          : t('Quy trình')
  const parents = state.parents
  const links = useRef(new Map<string, HTMLButtonElement>())
  // A review decision may still be locked. Show its instructions and
  // blockers, without moving focus onto an answer or selecting it.
  const requestedReview = requested && subtasks.some(part => part.id === countPartId && part.kind === 'choice')
    ? requested.id : undefined
  useLayoutEffect(() => {
    if (requestedReview) links.current.get(requestedReview)?.scrollIntoView({ block: 'center' })
  }, [requestedReview])
  const completing = useRef<{ step: string; control: Element } | null>(null)
  // A completed step can collapse along with the focused checkbox/slider.
  // Follow the hand-off only if that control disappeared during this edit.
  useLayoutEffect(() => {
    const before = completing.current
    if (!before) return
    if (before.control.isConnected && document.activeElement === before.control && pending) return
    completing.current = null
    if (
      before.control.isConnected ||
      document.activeElement !== document.body ||
      !state.done.has(before.step)
    )
      return
    const available = workflow.nodes.filter(
      (n) => !state.skipped.has(n.id) && !state.done.has(n.id) && !state.waiting(n.id).length,
    )
    const next = available.find((n) => parents.get(n.id)?.includes(before.step)) ?? available[0]
    const target = links.current.get(next?.id ?? before.step)
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'nearest' })
  })
  function progress(step: string, id: string, value: number) {
    const control = document.activeElement
    if (control && links.current.get(step)?.parentElement?.contains(control)) {
      completing.current = { step, control }
    }
    onProgress?.(id, value)
  }
  const chains = new Map(workflow.chains.map((c) => [c.id, c.title]))
  const label = (id: string, chainId: string) => {
    const step = state.nodes.get(id)
    if (!step) return ''
    return step.chainId === chainId ? step.title : chains.get(step.chainId) + ' · ' + step.title
  }
  function jump(id: string) {
    expand((current) => ({ ...current, [id]: true }))
    requestAnimationFrame(() => {
      const target = links.current.get(id)
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({
        block: 'center',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
    })
  }
  return (
    <section className="wf-run">
      <div className="wf-title">
        <Route size={17} />
        <h3>{heading}</h3>
        <span>
          {preview && !state.done.size
            ? t('{0} bước', workflow.nodes.length)
            : t('{0}/{1} bước', state.done.size, workflow.nodes.length - state.skipped.size)}
        </span>
      </div>
      {workflow.chains.map((chain) => {
        const nodes = workflow.nodes.filter((n) => n.chainId === chain.id)
        const order = new Map(
          nodes.filter((n) => !state.skipped.has(n.id)).map((n, i) => [n.id, i + 1]),
        )
        const active = nodes.find(
          (n) => !state.skipped.has(n.id) && !state.done.has(n.id) && !state.waiting(n.id).length,
        )?.id
        return (
          <div key={chain.id} className="wf-lane">
            {(workflow.chains.length > 1 ||
              (chain.title !== heading &&
                chain.title !== workflow.title &&
                chain.title !== t('Nhánh {0}', 1))) && <h4>{chain.title}</h4>}
            {nodes.map((node) => {
              const skipped = state.skipped.has(node.id)
              const { rule, answer } = state.condition(node)
              const done = state.done.has(node.id),
                waiting = state.waiting(node.id),
                holding = state.holding(node.id)
              const parts = state.parts(node)
              const unresolved = !!rule && !state.done.has(rule.id)
              const blockers = [
                ...new Set(
                  waiting.map((n) => {
                    const depends = n.when && state.nodes.get(n.when.step)
                    return depends && !state.done.has(depends.id) ? depends.id : n.id
                  }),
                ),
              ]
              const open = Object.hasOwn(expanded, node.id)
                ? expanded[node.id]
                : !compact && active === node.id
              const prev = (parents.get(node.id) ?? []).filter((id) => !state.skipped.has(id))
              return (
                <div
                  className="wf-node"
                  key={node.id}
                  data-state={
                    skipped ? 'skipped' : done ? 'done' : waiting.length ? 'waiting' : 'ready'
                  }
                  data-open={open}
                >
                  <button
                    className="wf-summary"
                    data-start-focus={requestedReview === node.id || undefined}
                    ref={(el) => {
                      if (el) links.current.set(node.id, el)
                      else links.current.delete(node.id)
                    }}
                    type="button"
                    aria-expanded={open}
                    onClick={() => expand({ ...expanded, [node.id]: !open })}
                  >
                    <span className="wf-index">
                      {skipped ? (
                        '–'
                      ) : done ? (
                        <Check size={14} />
                      ) : waiting.length ? (
                        <LockKeyhole size={12} />
                      ) : (
                        order.get(node.id)
                      )}
                    </span>
                    <span className="wf-caption">
                      {node.title}
                      {rule && answer && <small>{t('Nếu chọn “{1}” ở bước “{0}”', rule.title, answer)}</small>}
                      {skipped && <small>{t('Bước này được bỏ qua')}</small>}
                      {!skipped && !unresolved && blockers.length > 0 && (
                        <small>
                          {t('Chờ {0}', blockers.map((id) => label(id, chain.id)).join(', '))}
                        </small>
                      )}
                    </span>
                    <span className="wf-percent">
                      {!skipped &&
                        ((!preview && !waiting.length) || parts.some((part) => part.value > 0)) &&
                        metrics(parts).percent + '%'}
                    </span>
                    {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  </button>
                  {open && (
                    <div className="wf-detail">
                      {![parentTitle, node.title, workflow.title].includes(node.instructions) && (
                        <p>{node.instructions}</p>
                      )}
                      {(node.input || node.output || node.criteria) && (
                        <dl>
                          {node.input && (
                            <div>
                              <dt>{t('Đầu vào')}</dt>
                              <dd>{node.input}</dd>
                            </div>
                          )}
                          {node.output && (
                            <div>
                              <dt>{t('Đầu ra')}</dt>
                              <dd>{node.output}</dd>
                            </div>
                          )}
                          {node.criteria && (
                            <div>
                              <dt>{t('Tiêu chí hoàn thành')}</dt>
                              <dd>{node.criteria}</dd>
                            </div>
                          )}
                        </dl>
                      )}
                      {!!prev.length && (
                        <div className="wf-wait">
                          <span>
                            <CornerDownRight size={13} />
                            {t('Cần xong trước')}
                          </span>
                          {prev.map((pid) => (
                            <button
                              key={pid}
                              type="button"
                              className="pt-link"
                              onClick={() => jump(pid)}
                            >
                              {state.done.has(pid) && <Check size={14} />}
                              {label(pid, chain.id)}
                            </button>
                          ))}
                        </div>
                      )}
                      {!skipped && parts.length > 0 && (
                        <Tracking
                          parts={parts}
                          countPartId={countPartId}
                          heading={
                            parts.length === 1 && parts[0].title === node.title
                              ? node.title
                              : parentTitle
                          }
                          locked={locked || !onProgress || !!waiting.length || !!holding.length}
                          pending={pending}
                          onProgress={(id, v) => progress(node.id, id, v)}
                        />
                      )}
                      {!!holding.length && (
                        <small className="wf-hold">
                          {t(
                            'Muốn sửa bước này, hãy đặt lại tiến độ của {0} trước.',
                            holding.map((n) => label(n.id, chain.id)).join(', '),
                          )}
                        </small>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )
      })}
      {!!state.independent.length && (
        <Tracking
          parts={state.independent}
          countPartId={countPartId}
          locked={locked || !onProgress}
          pending={pending}
          onProgress={(id, v) => onProgress?.(id, v)}
        />
      )}
    </section>
  )
}
