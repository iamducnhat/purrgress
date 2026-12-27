import { Languages } from 'lucide-react'
import { useEffect, useState } from 'react'
import { deviceOrOriginal, hubRpc, type Listing } from '@/lib/hub'
import { readTemplate, type Template } from '@/lib/templates'
import { LANGUAGES, LANGUAGE_NAMES, type Language, isLanguage } from '@/lib/languages'
import { moveInputs, type TranslationFile } from '@/lib/template-locales'
import { printSizes } from '@/lib/print-trial'
import { defaults } from './Fill'
import { hubError } from './Common'
import { useLanguage } from '../Language'

export function useEdition(row: Listing, preferred?: Language) {
  const t = useLanguage()
  const locales = row.builtIn
    ? LANGUAGES
    : [row.language, ...(row.languages ?? []).map((l) => l.language)]
  const search = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null
  const [wanted, want] = useState<Language>(() => {
    const url = search?.get('edition') ?? null
    const initial = preferred ?? (isLanguage(url) ? url : t.language)
    return locales.includes(initial) ? initial : row.language
  })
  const [{ doc, id, values }, setEdition] = useState(() => ({
    doc: row.document,
    id: row.builtIn ? row.language : '',
    values: {
      ...defaults(row.document),
      ...(row.builtIn && row.id === 'print-run'
        ? printSizes(search?.get('samplePrint') ?? null)
        : {}),
    },
  }))
  const [error, warn] = useState('')
  const selected = row.languages?.find((l) => l.language === wanted)
  const editionId = row.builtIn ? wanted : (selected?.id ?? '')
  const choosing = wanted !== doc.language || id !== editionId
  useEffect(() => {
    if (!choosing) return
    let active = true
    async function load(): Promise<Template> {
      if (wanted === row.language) return row.document
      if (row.builtIn) return deviceOrOriginal(row.id, wanted)!.document
      if (!editionId) throw Error('stale')
      const page = await hubRpc<TranslationFile>('translation', { id: row.id, edition: editionId })
      if (!page.published || page.revision !== row.revision || page.language !== wanted)
        throw Error('stale')
      return readTemplate(page.document)
    }
    void load()
      .then((next) => {
        if (active)
          setEdition((prev) => ({
            doc: next,
            id: editionId,
            values: moveInputs(prev.doc, next, prev.values),
          }))
      })
      .catch((e) => {
        if (active) {
          warn(hubError(t, e))
          want(row.language)
        }
      })
    return () => {
      active = false
    }
  }, [
    row.id,
    row.revision,
    row.builtIn,
    row.document,
    row.language,
    t,
    wanted,
    editionId,
    choosing,
  ])
  const change = (values: Record<string, string>) => setEdition((old) => ({ ...old, values }))
  function picker(manage: () => void, busy: boolean, offline: boolean, clear: () => void) {
    const desk =
      !row.builtIn &&
      !row.held &&
      !offline &&
      row.visibility !== 'device' &&
      (row.mine || row.accepting || row.contributed)
    if (!desk && locales.length < 2 && !error) return
    return (
      <div className="hub-editions">
        {locales.length > 1 && (
          <label>
            <Languages size={15} />
            <select
              aria-label={t('Ngôn ngữ của mẫu')}
              value={wanted}
              disabled={busy || choosing}
              onChange={(e) => {
                warn('')
                clear()
                want(e.target.value as Language)
              }}
            >
              {locales.map((l) => (
                <option value={l} key={l}>
                  {LANGUAGE_NAMES[l]}
                  {!row.builtIn && l === row.language ? ' · ' + t('Bản gốc') : ''}
                </option>
              ))}
            </select>
          </label>
        )}
        {choosing ? (
          <small role="status">{t('Đang tải…')}</small>
        ) : (
          selected && <small>{t('Bản dịch của {0}', selected.credit || t('Ẩn danh'))}</small>
        )}
        {desk && (
          <button type="button" className="pt-link" disabled={busy || choosing} onClick={manage}>
            {row.pending
              ? t('{0} bản dịch chờ duyệt', row.pending)
              : row.mine
                ? t('Bản dịch và phiên bản')
                : row.contributed
                  ? t('Bản dịch của tôi')
                  : t('Đề xuất bản dịch')}
          </button>
        )}
        {error && (
          <small className="form-error" role="alert">
            {error}
          </small>
        )}
      </div>
    )
  }
  return { values, change, doc, picker, choosing, localized: locales.length > 1 }
}
