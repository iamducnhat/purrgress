import { browserStorage, temporaryTab } from '@/lib/browser-storage'
import { freeToolsHref, freeToolsName } from '@/lib/page-meta'
import { BackButton } from '../Navigation'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, ChevronDown, Plus, Search, Upload, ListFilter } from 'lucide-react'
import { useLanguage } from '../Language'
import { LANGUAGES, LANGUAGE_NAMES, type Language } from '@/lib/languages'
import {
  CATEGORIES,
  shareDraft,
  type Category,
  type Template,
  type TemplateKind,
} from '@/lib/templates'
import {
  getListing,
  hubRpc,
  starterCards,
  templateId,
  deviceItems,
  deviceOrOriginal,
  templateAddress,
  matchCard,
  score,
  type Listing,
  type Summary,
  type Page,
  type Query,
} from '@/lib/hub'
import { enabled } from '@/lib/cloud/client'
import type { Entry } from '@/lib/library'
import type { ProjectPlan } from '@/lib/types'
import { Card, hubError, kinds, categories } from './Common'
import { Create } from './Create'
import { Editor, type Draft } from './Editor'
import Translations from './Translations'
import { Detail } from './Detail'
import { Author } from './Author'
import { authorKey } from '@/lib/author-links'
import type { Boards } from './ChooseBoard'

export type HubProps = Boards & {
  requestProof:import('../evidence/Entry').AskProof
  id?: string
  select: (id?: string) => void
  seed?: ProjectPlan | Template
  create: (plan: ProjectPlan, taskId?: string, look?: Template["appearance"]) => string | null
  createOnAccount:(plan:ProjectPlan,workspace:string,taskId?:string,look?:Template['appearance'])=>Promise<string|null>
  signIn: () => void
  saveLocal: (entry: Entry, task: string) => string | null
  opened: (id: string) => void
}
function localItems() {
  try {
    return deviceItems(browserStorage())
  } catch {
    return []
  }
}

function Collection({
  query,
  open,
  signed,
  create,
  signIn,
}: {
  query: Query
  open: (id: string) => void
  signed: boolean
  create: () => void
  signIn: () => void
}) {
  const t = useLanguage()
  const community = useRef<HTMLHeadingElement>(null)
  const [saved] = useState(localItems)
  const [stats, record] = useState<Summary[]>([])
  const [items, add] = useState<Summary[]>([])
  const [more, hasMore] = useState(false)
  const [offset, turn] = useState(0)
  const [retry, reload] = useState(0)
  const [offline, failed] = useState(false)
  const address = templateAddress(
    query.query ?? '',
    typeof window === 'undefined' ? undefined : window.location.href,
  )
  const online = !address && enabled && (query.scope === 'public' || signed)
  const [loading, load] = useState(online)
  const builtins = useMemo(() => starterCards(t.language, stats), [t.language, stats])
  useEffect(() => {
    if (!online) return
    let active = true
    const delay = window.setTimeout(
      async () => {
        try {
          if (query.scope !== 'mine' && !offset)
            void hubRpc<Page>('list', { scope: 'originals' })
              .then((data) => {
                if (active) record(data.items)
              })
              .catch(() => {})
          const page = await hubRpc<Page>('list', { ...query, offset })
          if (active) {
            add((current) =>
              offset
                ? [
                    ...current,
                    ...page.items.filter((r) => !current.some((prior) => prior.id === r.id)),
                  ]
                : page.items,
            )
            hasMore(page.more)
          }
        } catch {
          if (active) failed(true)
        } finally {
          if (active) load(false)
        }
      },
      query.query ? 240 : 0,
    )
    return () => {
      active = false
      window.clearTimeout(delay)
    }
  }, [online, query, offset, retry])
  const matches = (row: Summary) => matchCard(row, query)
  const local = (
    query.scope === 'public'
      ? builtins
      : query.scope === 'mine'
        ? saved
        : builtins.filter((row) => row.used)
  ).filter(matches)
  if (query.sort === 'rating') local.sort((a, b) => score(b).average - score(a).average)
  if (query.sort === 'uses') local.sort((a, b) => b.uses - a.uses)
  // The server has no locale-specific text for built-ins. Their usage is
  // fetched separately so client-side search also works in the Used tab.
  const rows = items.filter((r) => !r.builtIn && r.name)
  function section(list: Summary[], title: string) {
    if (!list.length) return null
    return (
      <section className="hub-group">
        <div className="hub-between hub-group-top">
          <h2 ref={list === rows ? community : undefined} tabIndex={-1}>
            {title}
          </h2>
          {list === local && query.scope === 'public' && rows.length > 0 && (
            <button
              className="pt-link"
              type="button"
              onClick={() => {
                community.current?.focus({ preventScroll: true })
                community.current?.scrollIntoView({ block: 'start' })
              }}
            >
              {t('Cộng đồng')} <ChevronDown size={14} />
            </button>
          )}
        </div>
        <div className="hub-grid">
          {list.map((r) => (
            <Card row={r} language={query.language} key={r.id} open={() => open(r.id)} visit={open} />
          ))}
        </div>
      </section>
    )
  }
  const needLogin = enabled && query.scope !== 'public' && !signed
  if (address) {
    const target = address.id
    return (
      <div className="hub-blank">
        <BookOpen size={27} />
        {target ? (
          <button type="button" className="pt-quiet" onClick={() => open(target)}>
            {t('Mở mẫu từ liên kết')}
          </button>
        ) : (
          <p role="status">{t('Dán liên kết mẫu đã sao chép từ Purrgress.')}</p>
        )}
      </div>
    )
  }
  return (
    <>
      {needLogin && (
        <button type="button" className="pt-ghost" onClick={signIn}>
          {t('Đăng nhập để xem mẫu trong tài khoản')}
        </button>
      )}
      {/* Keep the first cards still while online results load. */}
      {query.scope === 'public' && section(local, t('Mẫu của Purrgress'))}
      {section(
        rows,
        t.message(
          query.scope === 'public' ? 'Cộng đồng' : query.scope === 'used' ? 'Đã dùng' : 'Tài khoản',
        ),
      )}
      {loading && (
        <p role="status" className="hub-loading">
          {t('Đang tải…')}
        </p>
      )}
      {offline ? (
        <div className="hub-meta" role="status">
          {t('Chưa tải được mẫu trực tuyến.')}
          <button
            type="button"
            className="pt-link"
            onClick={() => {
              failed(false)
              load(true)
              reload((v) => v + 1)
            }}
          >
            {t('Thử lại')}
          </button>
        </div>
      ) : (
        more &&
        !loading && (
          <button
            type="button"
            className="pt-ghost"
            onClick={() => {
              load(true)
              turn(offset + 24)
            }}
          >
            {t('Xem thêm')}
            <ChevronDown size={16} />
          </button>
        )
      )}
      {query.scope !== 'public' &&
        section(local, query.scope === 'mine' ? t('Trên máy này') : t('Mẫu của Purrgress'))}
      {query.scope === 'public' &&
        online &&
        !items.length &&
        !offline &&
        !loading &&
        !query.query?.trim() &&
        !query.kind &&
        !query.category &&
        !query.language && (
          <section className="hub-between hub-invite">
            <div>
              <h2>{t('Cộng đồng')}</h2>
              <p>
                {t(
                  'Bạn có quy trình hay dùng? Tạo mẫu để người khác điền thông tin của họ và làm theo từng bước.',
                )}
              </p>
            </div>
            <button type="button" className="pt-quiet" onClick={create}>
              <Plus size={15} />
              {t('Tạo mẫu để chia sẻ')}
            </button>
          </section>
        )}
      {!local.length &&
        !rows.length &&
        !loading &&
        !offline &&
        (!needLogin || query.scope === 'mine') && (
          <div className="hub-blank">
            <BookOpen size={30} />
            <h2>
              {query.scope === 'mine' && !query.kind && !query.query
                ? t('Bạn chưa lưu mẫu nào.')
                : query.scope === 'used'
                  ? t('Dùng một mẫu rồi quay lại đây để đánh giá.')
                  : t('Không tìm thấy mẫu phù hợp.')}
            </h2>
          </div>
        )}
    </>
  )
}

function Selected({
  language,
  props,
  id,
  edit,
  back,
  toAuthor,
}: {
  props: HubProps
  id: string
  edit: (draft: Draft) => void
  back: () => void
  toAuthor: boolean
  language?:Language
}) {
  const t = useLanguage()
  const [desk,manage]=useState(false)
  const [listing, replace] = useState<Listing>()
  const [error, hint] = useState('')
  const [offline, failed] = useState(false)
  const [retry, reload] = useState(0)
  useEffect(() => {
    let active = true
    void getListing(id, t.language)
      .then((x) => {
        if (active) {
          replace(x)
          failed(false)
          hint('')
        }
      })
      .catch((e) => {
        if (!active) return
        try {
          const original = deviceOrOriginal(id, t.language)
          if (original) {
            replace(original)
            failed(true)
            return
          }
        } catch {
          /* Present a recoverable message. */
        }
        hint(hubError(t, e))
      })
    return () => {
      active = false
    }
  }, [id, t, retry])
  if(listing&&desk)return <Translations row={listing}
    reload={async()=>replace(await getListing(id,t.language))}
    exit={()=>{manage(false);window.scrollTo(0,0)}}
    edit={doc=>edit({doc,account:props.cloud.account?.id})}/>
  return (
    <>
      <BackButton className="hub-back" onBack={back} label={toAuthor ? t('Trang tác giả') : t('Thư viện mẫu')} />
      {error || offline ? (
        <div role="status" className="hub-meta">
          {error || t('Chưa tải được mẫu trực tuyến.')}{' '}
          <button className="pt-link" type="button" onClick={() => reload((x) => x + 1)}>
            {t('Thử lại')}
          </button>
        </div>
      ) : null}
      {listing ? (
        <Detail
          key={listing.id+':'+listing.revision}
          row={listing}
          preferred={language}
          manage={()=>{manage(true);window.scrollTo(0,0)}}
          offline={offline}
          props={props}
          reload={async () => replace(await getListing(id, t.language))}
          back={back}
          edit={(copy,doc) =>
            edit({
              doc:copy&&doc?doc:listing.document,
              original: copy ? undefined : listing,
              account: props.cloud.account?.id,
            })
          }
        />
      ) : !error ? (
        <p>{t('Đang tải…')}</p>
      ) : null}
    </>
  )
}

// The library swaps pages in place. A card can arrive after the first paint
// when the user returns from a community template. Wait only while the user
// is still on the fallback heading, never move focus away from their work.
function useHubFocus(page: string) {
  const root = useRef<HTMLElement>(null)
  const previous = useRef(page)
  useLayoutEffect(() => {
    const from = previous.current
    previous.current = page
    const hub = root.current
    if (from === page || !hub) return
    const trigger = from === 'choose' || from === 'import'
      ? '[data-create="' + from + '"]'
      : from === 'editor'
        ? '.hub-tools'
        : '[data-template="' + CSS.escape(from) + '"]'
    const fallback = hub.querySelector<HTMLElement>('h1, .hub-back') ?? hub
    const restore = () => {
      const target = hub.querySelector<HTMLElement>(trigger)
      if (!target) return false
      target.focus({ preventScroll: true })
      target.scrollIntoView({ block: 'nearest' })
      return true
    }
    if (restore()) return
    if (fallback.tagName !== 'BUTTON') fallback.tabIndex = -1
    fallback.focus({ preventScroll: true })
    const returningToCard = templateId(from) &&
      (['templates', 'my-templates', 'used-templates'].includes(page) || authorKey(page))
    if (!returningToCard && !(from === 'editor' && templateId(page))) return
    const observer = new MutationObserver(() => {
      if (document.activeElement !== fallback || restore()) observer.disconnect()
    })
    observer.observe(hub, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [page])
  return root
}

export default function TemplateHub(props: HubProps) {
  const t = useLanguage()
  const account = props.cloud.account?.id
  const [draft, compose] = useState<Draft | undefined>(() =>
    props.seed
      ? {
          doc:
            'format' in props.seed
              ? props.seed
              : shareDraft(props.seed, (i) => t('Thành viên {0}', i)),
          account,
        }
      : undefined,
  )
  const [mode, change] = useState<'choose' | 'import'>()
  const root = useHubFocus(draft ? 'editor' : mode ?? props.id ?? 'templates')
  const listScope =
    props.id === 'my-templates' ? 'mine' : props.id === 'used-templates' ? 'used' : 'public'
  const [last, filter] = useState<Query>({ scope: listScope, sort: 'recent' })
  const query = useMemo<Query>(
    () => (last.scope === listScope ? last : { scope: listScope, sort: last.sort }),
    [last, listScope],
  )
  const author = authorKey(props.id)
  const [parent, returnTo] = useState<string>()
  const [epoch, fresh] = useState(0)
  const [filters, toggle] = useState(false)
  const types = ['project', 'workflow', 'bundle'] as const
  const scope = enabled ? (['public', 'mine', 'used'] as const) : (['public', 'mine'] as const)
  const tabs = { public: 'Khám phá', mine: 'Mẫu của tôi', used: 'Đã dùng' }
  function top() {
    window.scrollTo(0, 0)
  }
  function select(id?: string) {
    if (id && listScope !== 'public') returnTo(props.id)
    else if (author && id) returnTo(props.id)
    else if (!id || authorKey(id)) returnTo(undefined)
    compose(undefined)
    change(undefined)
    props.select(id)
    fresh((x) => x + 1)
    top()
  }
  function edit(d: Draft) {
    compose(d)
    top()
  }
  return (
    <section className="hub" ref={root} aria-label={t('Thư viện mẫu')}>
      {draft ? (
        <Editor
          draft={draft}
          owner={account}
          signIn={props.signIn}
          exit={() => {
            compose(undefined)
            if (props.seed) props.select()
            top()
          }}
          done={select}
        />
      ) : mode ? (
        <>
          <BackButton className="hub-back" onBack={() => change(undefined)} label={t('Thư viện mẫu')} />
          <Create boards={props} initial={mode} start={(doc) => edit({ doc, account })} />
        </>
      ) : author ? (
        <Author
          key={[author, account, t.language].join()}
          id={author}
          back={() => select(authorKey(parent) ? undefined : parent)}
          open={select}
        />
      ) : props.id && listScope === 'public' ? (
        <Selected
          key={[props.id, account, t.language, epoch].join()}
          props={{ ...props, select }}
          id={props.id}
          toAuthor={!!authorKey(parent)}
          language={last.language}
          edit={edit}
          back={() => select(parent)}
        />
      ) : (
        <>
          <div className="hub-between hub-intro">
            <div>
              <h1>{t('Thư viện mẫu')}</h1>
              <p>{t('Bắt đầu cả dự án từ một mẫu, hoặc gắn từng quy trình vào việc đang làm.')}</p>
            </div>
            <div className="wf-actions">
              {listScope === 'public' && !temporaryTab && process.env.NEXT_PUBLIC_PURRGRESS_STATIC === '1' && (
                <a className="pt-link" href={freeToolsHref(t.language) + '#templates'}
                  hrefLang={t.language === 'vi' ? 'vi' : 'en'}>
                  {freeToolsName[t.language]}
                </a>
              )}
              <button className="pt-quiet" type="button" data-create="import" onClick={() => change('import')}>
                <Upload size={16} />
                {t('Nhập JSON')}
              </button>
              <button className="pt-quiet" type="button" data-create="choose" onClick={() => change('choose')}>
                <Plus size={18} />
                {t('Tạo mẫu')}
              </button>
            </div>
          </div>
          <div className="hub-between hub-nav">
            <div>
              {scope.map((s) => (
                <button
                  type="button"
                  key={s}
                  aria-pressed={s === query.scope}
                  onClick={() => {
                    filter({ scope: s, sort: query.sort })
                    props.select(
                      s === 'mine' ? 'my-templates' : s === 'used' ? 'used-templates' : undefined,
                    )
                    returnTo(undefined)
                  }}
                >
                  {t.message(tabs[s])}
                </button>
              ))}
            </div>
            <span className="hub-find">
              <label className="hub-search">
                <Search size={17} />
                <input
                  type="search"
                  maxLength={120}
                  aria-label={t('Tìm mẫu')}
                  placeholder={t('Tìm mẫu')}
                  value={query.query ?? ''}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      const address = templateAddress(e.currentTarget.value, window.location.href)
                      if (address?.id) {
                        e.preventDefault()
                        select(address.id)
                      }
                    }
                  }}
                  onChange={(e) => filter({ ...query, query: e.target.value })}
                />
              </label>
              <button
                className="hub-toggle"
                type="button"
                aria-label={t('Lọc')}
                aria-expanded={filters}
                aria-controls="hub-more"
                onClick={() => toggle(!filters)}
              >
                <ListFilter size={17} />
                {[query.category, query.language, query.sort !== 'recent'].filter(Boolean).length ||
                  ''}
              </button>
            </span>
          </div>
          <div className="hub-between hub-filters">
            <div className="wf-actions">
              <button
                type="button"
                aria-pressed={!query.kind}
                onClick={() => filter({ ...query, kind: undefined })}
              >
                {t('Tất cả')}
              </button>
              {types.map((k) => (
                <button
                  type="button"
                  key={k}
                  aria-pressed={k === query.kind}
                  onClick={() => filter({ ...query, kind: k as TemplateKind })}
                >
                  {t.message(kinds[k])}
                </button>
              ))}
            </div>
            <div id="hub-more" data-reveal={filters} className="wf-actions">
              <select
                value={query.category ?? ''}
                aria-label={t('Danh mục')}
                onChange={(e) =>
                  filter({ ...query, category: (e.target.value as Category) || undefined })
                }
              >
                <option value="">{t('Mọi danh mục')}</option>
                {CATEGORIES.map((k) => (
                  <option key={k} value={k}>
                    {t.message(categories[k])}
                  </option>
                ))}
              </select>
              {enabled && (
                <select
                  value={query.language ?? ''}
                  aria-label={t('Ngôn ngữ')}
                  onChange={(e) =>
                    filter({ ...query, language: (e.target.value as Language) || undefined })
                  }
                >
                  <option value="">{t('Mọi ngôn ngữ')}</option>
                  {LANGUAGES.map((k) => (
                    <option key={k} value={k}>
                      {LANGUAGE_NAMES[k]}
                    </option>
                  ))}
                </select>
              )}
              <select
                value={query.sort}
                aria-label={t('Sắp xếp')}
                onChange={(e) => filter({ ...query, sort: e.target.value as Query['sort'] })}
              >
                <option value="recent">{t('Mới nhất')}</option>
                <option value="rating">{t('Đánh giá cao')}</option>
                <option value="uses">{t('Dùng nhiều')}</option>
              </select>
            </div>
          </div>
          <Collection
            key={[account, t.language, JSON.stringify(query), epoch].join()}
            query={query}
            signed={!!account}
            create={() => {
              change('choose')
              top()
            }}
            signIn={props.signIn}
            open={select}
          />
        </>
      )}
    </section>
  )
}
