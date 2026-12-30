import { tabHref } from '@/lib/browser-storage'
import { BackButton } from '../Navigation'
import { useEffect, useState } from 'react'
import { Check, Link2, PenLine } from 'lucide-react'
import { enabled } from '@/lib/cloud/client'
import { authorPath, authorSettingsPath } from '@/lib/author-links'
import { hubRpc, starterCards, type Summary, type Page } from '@/lib/hub'
import type { TemplateKind } from '@/lib/templates'
import { colorScheme } from '@/lib/themes'
import { BrandMark } from '../Brand'
import { useSystemDark } from '../AppearanceSwitcher'
import { useLanguage } from '../Language'
import { useDisplay } from '../Display'
import { Card, kinds, penLabel, hubError } from './Common'

type AuthorPage = { id: string; name: string; bio: string; items: Summary[] }
export function Author({
  id,
  back,
  open,
}: {
  id: string
  back: () => void
  open: (key: string) => void
}) {
  const t = useLanguage()
  const { prefs } = useDisplay()
  const systemDark = useSystemDark()
  const coat = prefs?.currentTheme
  const official = id === 'purrgress'
  const [page, show] = useState<AuthorPage | undefined>(() =>
    official
      ? {
          id,
          name: 'Purrgress',
          bio: '',
          items: starterCards(t.language),
        }
      : undefined,
  )
  const [error, fail] = useState('')
  const [retry, attempt] = useState(0)
  const [kind, filter] = useState<TemplateKind>()
  const [copied, mark] = useState<'copied' | 'manual'>()
  const link = new URL(authorPath(id, t.language), location.href).href
  const own = prefs?.author.id === id
  useEffect(() => {
    if (official && !enabled) return
    let version = 0
    const load = async () => {
      const here = ++version
      try {
        const next = official
          ? {
              id,
              name: 'Purrgress',
              bio: '',
              items: starterCards(
                t.language,
                (await hubRpc<Page>('list', { scope: 'originals' })).items,
              ),
            }
          : await hubRpc<AuthorPage>('author', { id })
        if (here !== version) return
        if (
          next.id !== id ||
          !next.items?.length ||
          next.items.some((item) => item.visibility !== 'public' || item.held || item.author !== id)
        )
          throw Error('not_available')
        show(next)
        fail('')
      } catch (error) {
        if (here !== version || official) return
        show(undefined)
        fail(hubError(t, error))
      }
    }
    void load()
    window.addEventListener('focus', load)
    return () => {
      version++
      window.removeEventListener('focus', load)
    }
  }, [id, official, t, retry])
  useEffect(() => {
    if (copied !== 'copied') return
    const timer = setTimeout(() => mark(undefined), 2300)
    return () => clearTimeout(timer)
  }, [copied])
  const name = page ? penLabel(t, page.name, id) : ''
  const types = (['project', 'workflow', 'bundle'] as const).filter((key) =>
    page?.items.some((row) => row.kind === key),
  )
  const current = kind && types.length > 1 && types.includes(kind) ? kind : undefined
  return (
    <>
      <BackButton className="hub-back" onBack={back} label={t('Thư viện mẫu')} />
      {page ? (
        <section className="hub-author-page">
          <header className="hub-author-intro">
            <span className="hub-author-avatar" aria-hidden="true" data-official={official}>
              {official && coat ? (
                <BrandMark
                  theme={coat.theme}
                  scheme={colorScheme(coat.theme, coat.mode, systemDark)}
                />
              ) : (
                Array.from(name).slice(0, 1).join('').toLocaleUpperCase(t.language)
              )}
            </span>
            <div className="hub-author-name">
              <h1>{name}</h1>
              {page.bio && <p>{page.bio}</p>}
              <small>{t('{0} mẫu công khai', page.items.length)}</small>
            </div>
            <div className="wf-actions">
              {own && (
                <a
                  className="pt-quiet"
                  href={tabHref(authorSettingsPath(t.language))}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <PenLine size={15} />
                  {t('Sửa hồ sơ')}
                </a>
              )}
              <button
                type="button"
                className="pt-quiet"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(link)
                    mark('copied')
                  } catch {
                    mark('manual')
                  }
                }}
              >
                {copied === 'copied' ? <Check size={16} /> : <Link2 size={16} />}
                <span aria-live="polite">
                  {copied === 'copied' ? t('Đã sao chép') : t('Sao chép liên kết')}
                </span>
              </button>
            </div>
          </header>
          {copied === 'manual' && (
            <input
              readOnly
              value={link}
              aria-label={t('Sao chép liên kết')}
              onFocus={(e) => e.currentTarget.select()}
            />
          )}
          {types.length > 1 && (
            <div className="hub-nav hub-author-nav">
              <div>
                <button type="button" aria-pressed={!current} onClick={() => filter(undefined)}>
                  {t('Tất cả')}
                </button>
                {types.map((key) => (
                  <button
                    type="button"
                    key={key}
                    aria-pressed={current === key}
                    onClick={() => filter(key)}
                  >
                    {t.message(kinds[key])}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="hub-grid">
            {page.items
              .filter((row) => !current || row.kind === current)
              .map((row) => (
                <Card key={row.id} row={row} open={() => open(row.id)} hideAuthor />
              ))}
          </div>
        </section>
      ) : error ? (
        <div className="hub-blank">
          <p role="status">{error}</p>
          <button
            className="pt-quiet"
            onClick={() => {
              fail('')
              attempt((x) => x + 1)
            }}
          >
            {t('Thử lại')}
          </button>
        </div>
      ) : (
        <p role="status">{t('Đang tải…')}</p>
      )}
    </>
  )
}
