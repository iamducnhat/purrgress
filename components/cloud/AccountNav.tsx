import { CircleUserRound } from 'lucide-react'
import type { Cloud } from '@/lib/cloud/use-cloud'
import { useLanguage } from '../Language'
import { initials } from '../board/view'
import Inbox from './Inbox'

export default function AccountNav({
  cloud,
  account,
  enter,
  canEnter = true,
}: {
  cloud: Cloud
  account: () => void
  enter: (id: string, taskId?: string) => Promise<string | null>
  canEnter?: boolean
}) {
  const tr = useLanguage()
  const user = cloud.account
  const name = cloud.info?.displayName
  return (
    <div className="pg-session" data-signed={!!user} aria-hidden={!cloud.hydrated}>
      {user && <Inbox key={user.id} cloud={cloud} canEnter={canEnter} enter={enter} />}
      <button
        className={user ? 'pg-who' : 'pg-signin'}
        disabled={!cloud.hydrated}
        type="button"
        aria-haspopup="dialog"
        title={user ? tr('Tài khoản') : tr('Đăng nhập')}
        aria-label={user ? tr('Tài khoản') : tr('Đăng nhập')}
        onClick={() => {
          if (user) void cloud.refresh()
          account()
        }}
      >
        {user && name ? (
          <span aria-hidden="true">{initials(name)}</span>
        ) : (
          <CircleUserRound size={user ? 21 : 17} />
        )}
        {!user && <span>{tr('Đăng nhập')}</span>}
      </button>
    </div>
  )
}
