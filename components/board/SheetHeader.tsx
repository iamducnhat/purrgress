import { Pencil, X, type LucideIcon } from 'lucide-react'
import { BackButton } from '../Navigation'
import { useLanguage } from '../Language'

type Actions = {
  edit?: () => void
  pending?: boolean
  close: () => void
}

export function SheetHeader({
  name,
  back,
  backRef,
  icon: Icon,
  close,
  edit,
  pending,
}: Actions & {
  name: string
  icon?: LucideIcon
  back?: () => void
  backRef?: React.Ref<HTMLButtonElement>
}) {
  const tr = useLanguage()
  return (
    <div className="pt-sheet-head">
      <BackButton ref={backRef} nested={!back} onBack={back ?? close} disabled={pending} />
      <span className="pt-sheet-kind">
        {Icon && <Icon size={17} />}
        {name}
      </span>
      <div>
        {edit && (
          <button
            type="button"
            className="pt-quiet pt-edit-info"
            title={tr('Sửa thông tin')}
            aria-label={tr('Sửa thông tin')}
            disabled={pending}
            onClick={edit}
          >
            <Pencil size={15} />
            <span>{tr('Sửa thông tin')}</span>
          </button>
        )}
        <button
          type="button"
          className="pt-ghost"
          onClick={close}
          disabled={pending}
          aria-label={tr('Đóng')}
          title={tr('Đóng')}
        >
          <X size={20} />
        </button>
      </div>
    </div>
  )
}
