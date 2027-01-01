import { tabHref } from '@/lib/browser-storage'
import { PolicyLinks } from '@/components/Policy'
import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import { LockKeyhole, RotateCw } from 'lucide-react'
import { LanguageProvider, LanguagePicker, useLanguage } from '@/components/Language'
import Brand from '@/components/Brand'
import ReportView from '@/components/evidence/ReportView'
import { validReportCode, type Publication } from '@/lib/reports'
import { isThemeId, DEFAULT_THEME } from '@/lib/themes'

// This entry point has no workspace, database session, board cache or analytics.
// Fragments are never sent in navigation or referrer headers.
function Viewer() {
  const t = useLanguage()
  const [data, set] = useState<Publication>()
  const [problem, warn] = useState<'gone' | 'network'>()
  const [attempt, retry] = useState(0)
  const root = document.documentElement
  const theme = root.dataset.theme
  useEffect(() => {
    const code = location.hash.slice(1)
    const controller = new AbortController()
    let current: Publication | undefined,
      timer = 0,
      expiry = 0
    let busy = false
    function clear() {
      window.clearTimeout(timer)
      window.clearTimeout(expiry)
    }
    function hide(message?: 'gone' | 'network') {
      current = undefined
      set(undefined)
      warn(message)
    }
    async function load() {
      if (busy || controller.signal.aborted) return
      if (!validReportCode(code)) {
        hide('gone')
        return
      }
      busy = true
      clear()
      try {
        const fetchReport = async (name: 'ping' | 'read') => {
          const reply = await fetch('/api/reports/' + name, {
            method: 'POST',
            credentials: 'omit',
            referrerPolicy: 'no-referrer',
            redirect: 'error',
            cache: 'no-store',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code }),
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(17000)]),
          })
          if (!reply.ok)
            throw Error(reply.status === 410 || reply.status === 404 ? 'gone' : 'network')
          return (await reply.json()) as Publication
        }
        let info = await fetchReport(current ? 'ping' : 'read')
        if (current && current.version !== info.version) info = await fetchReport('read')
        if (controller.signal.aborted) return
        const ms = Date.parse(info.expires) - Date.now()
        if (!Number.isFinite(ms) || ms <= 0) throw Error('gone')
        if (info.report) current = info
        if (
          !current ||
          current.report?.format !== 'purrgress.report.1' ||
          current.version !== info.version
        )
          throw Error('network')
        warn(undefined)
        set(current)
        if (ms < 2147483647)
          expiry = window.setTimeout(() => {
            clear()
            hide('gone')
          }, ms)
        timer = window.setTimeout(() => {
          if (!document.hidden) void load()
        }, 60000)
      } catch (error) {
        if (!controller.signal.aborted)
          hide(error instanceof Error && error.message === 'gone' ? 'gone' : 'network')
      } finally {
        busy = false
      }
    }
    const resume = () => {
      if (!document.hidden) void load()
    }
    const restart = () => {
      clear()
      controller.abort()
      hide()
      retry((n) => n + 1)
    }
    const onPage = (e: PageTransitionEvent) => {
      if (e.persisted) restart()
    }
    const pause = () => {
      clear()
      controller.abort()
      hide()
    }
    void load()
    window.addEventListener('hashchange', restart)
    window.addEventListener('pageshow', onPage)
    window.addEventListener('pagehide', pause)
    document.addEventListener('visibilitychange', resume)
    return () => {
      clear()
      controller.abort()
      window.removeEventListener('hashchange', restart)
      window.removeEventListener('pageshow', onPage)
      window.removeEventListener('pagehide', pause)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [attempt])
  const stamp = (s: string) =>
    new Date(s).toLocaleString(t.language, { dateStyle: 'medium', timeStyle: 'short' })
  return (
    <main className="pg-reader">
      <header className="pg-reader-head">
        <a href={tabHref('./')} aria-label="Purrgress" className="brand-lockup pg-lockup">
          <Brand
            theme={isThemeId(theme) ? theme : DEFAULT_THEME}
            scheme={root.dataset.scheme === 'dark' ? 'dark' : 'light'}
            perfect={false}
            cue={null}
          />
        </a>
        <LanguagePicker />
      </header>
      {data ? (
        <article className="pg-reader-body">
          <details className="pg-reader-note pg-report-clock">
            <summary><LockKeyhole size={15} />{t('Chỉ xem')}</summary>
            <div className="pg-report-stamp">
              <time dateTime={data.published}>{t('Cập nhật lúc {0}', stamp(data.published))}</time>
              <span><time dateTime={data.expires}>{t('Hết hạn lúc {0}', stamp(data.expires))}</time></span>
            </div>
            <PolicyLinks mode="report" />
          </details>
          <ReportView key={data.version} report={data.report} />
        </article>
      ) : (
        <div className="pg-report-lost" role="status">
          {problem ? (
            <>
              <LockKeyhole size={30} />
              <h1>
                {problem === 'gone'
                  ? t('Liên kết này không còn hiệu lực.')
                  : t('Chưa mở được báo cáo.')}
              </h1>
              <p>
                {problem === 'gone'
                  ? t('Hãy xin chủ dự án một liên kết mới.')
                  : t('Kiểm tra kết nối rồi thử lại.')}
              </p>
              <button
                type="button"
                className="pt-quiet"
                onClick={() => {
                  warn(undefined)
                  retry((n) => n + 1)
                }}
              >
                <RotateCw size={15} />
                {t('Tải lại')}
              </button>
            </>
          ) : (
            t('Đang tải…')
          )}
        </div>
      )}
      {!data && problem && <footer className="pg-report-end">
        <PolicyLinks mode="report" />
      </footer>}
    </main>
  )
}
const host = document.getElementById('purrgress')
if (host)
  createRoot(host).render(
    <LanguageProvider>
      <Viewer />
    </LanguageProvider>,
  )
