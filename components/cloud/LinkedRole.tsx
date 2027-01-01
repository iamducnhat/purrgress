import { useLanguage } from '@/components/Language'
import { Crown, Eye, Pencil, UserRoundCheck, Link2Off, X } from 'lucide-react'
import { useState } from 'react'
import { cloudMessage, roleText, rpc, type SharedBoard } from '@/lib/cloud/client'
import type { Cloud } from '@/lib/cloud/use-cloud'
import BoardDialog from '../board/BoardDialog'

export default function LinkedRole({ cloud, board }: { cloud: Cloud; board: SharedBoard }) {
  const tr = useLanguage()
  const Icon = { owner: Crown, viewer: Eye, editor: Pencil, contributor: UserRoundCheck }[
    board.role
  ]
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const member = board.plan.people.find((p) => p.id === board.person)
  if (!member || !cloud.account) return null
  const userId = cloud.account.id
  async function unlink() {
    if (!member || pending) return
    setPending(true)
    setError('')
    try {
      await rpc('unpair', { id: board.id, userId, person: member.id })
      cloud.updateLink(board.id, userId, null)
      setOpen(false)
      void cloud.refresh()
    } catch (err) {
      setError(cloudMessage(err))
    } finally {
      setPending(false)
    }
  }
  function close() {
    if (!pending) setOpen(false)
  }
  return (
    <>
      <button
        type="button"
        className="pt-self-role"
        disabled={cloud.busy}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true)
          setError('')
        }}
        title={tr.message(roleText[board.role]) + ' · ' + member.name + ' · ' + member.role}
      >
        <Icon size={14} />
        <span className="sr-only">{tr.message(roleText[board.role])}</span>
        <span data-user-content>
          {member.name} · {member.role}
        </span>
      </button>
      {open && (
        <BoardDialog title={tr('Vai trò của bạn')} onClose={close}>
          <div className="pt-account">
            <div className="pt-modal-head">
              <h2>{tr('Vai trò của bạn')}</h2>
              <button
                type="button"
                aria-label={tr('Đóng')}
                className="pt-ghost"
                disabled={pending}
                onClick={close}
              >
                <X size={18} />
              </button>
            </div>
            <div className="pt-pair-summary">
              <strong data-user-content>
                {member.name} · {member.role}
              </strong>
              <p data-user-content>{cloud.account.email}</p>
              <p>{tr('Quyền trên bảng · {0}', tr.message(roleText[board.role]))}</p>
            </div>
            <p className="pt-hint">
              {' '}
              {tr('Các việc đã giao sẽ được giữ lại.')}{' '}
              {board.role === 'contributor'
                ? tr('Bạn chỉ còn quyền xem.')
                : tr('Quyền của bạn trên bảng được giữ nguyên.')}
            </p>
            {error && (
              <p className="form-error" role="alert">
                {tr.message(error)}
              </p>
            )}
            <div className="pt-actions">
              <button type="button" className="pt-quiet" disabled={pending} onClick={close}>
                {tr('Giữ liên kết')}
              </button>
              <button
                type="button"
                className="pt-quiet pt-remove"
                disabled={pending}
                onClick={() => void unlink()}
              >
                <Link2Off size={15} />
                {tr('Bỏ ghép')}
              </button>
            </div>
          </div>
        </BoardDialog>
      )}
    </>
  )
}
