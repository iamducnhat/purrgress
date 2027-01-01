import { useState } from 'react'
import { Star, Flag, Pencil } from 'lucide-react'
import { useLanguage } from '../Language'
import { hubRpc, score, type Listing } from '@/lib/hub'
import { ratingLabel, hubError } from './Common'
import { enabled } from '@/lib/cloud/client'

export default function Reviews({
  row,
  signed,
  reload,
  signIn,
}: {
  row: Listing
  signed: boolean
  reload: () => Promise<void>
  signIn: () => void
}) {
  const t = useLanguage()
  const [filter, choose] = useState(0)
  const [hover, highlight] = useState(0)
  const [removing, remove] = useState(false)
  const [stars, setStars] = useState(row.myReview?.stars ?? 0)
  const [text, write] = useState(row.myReview?.message ?? '')
  const [reviewing, show] = useState(false)
  const [flag, report] = useState('')
  const [reason, setReason] = useState('spam')
  const [more, setMore] = useState(row.more)
  const [entries, append] = useState(row.reviews)
  const [busy, setBusy] = useState(false)
  const [info, inform] = useState('')
  const { count } = score(row)
  const locked = row.mine || row.held
  const canReview = !locked && signed && row.used
  async function send(op: 'rate' | 'unrate' | 'flag' | 'more' | 'filter', amount = filter) {
    if (busy) return
    setBusy(true)
    inform('')
    try {
      if (op === 'more' || op === 'filter') {
        const existing = op === 'more' ? entries : []
        const page = await hubRpc<Pick<Listing, 'reviews' | 'more'>>('reviews', {
          id: row.id,
          offset: existing.length,
          ...(amount ? { stars: amount } : {}),
        })
        choose(amount)
        append([...existing, ...page.reviews.filter((x) => !existing.some((y) => y.id === x.id))])
        setMore(page.more && page.reviews.length > 0)
        return
      }
      const data =
        op === 'rate'
          ? { stars, message: text.trim(), revision: row.revision }
          : op === 'flag'
            ? { reason, ...(flag === 'template' ? {} : { review: flag }) }
            : {}
      await hubRpc(op, { id: row.id, ...data })
      if (op === 'flag') {
        inform(t('Đã nhận báo cáo.'))
        report('')
        return
      }
      if (op === 'unrate') {
        setStars(0)
        write('')
      }
      show(false)
      remove(false)
      await reload()
      inform(op === 'rate' ? t('Đã lưu đánh giá.') : t('Đã xóa đánh giá.'))
    } catch (e) {
      inform(hubError(t, e))
    } finally {
      setBusy(false)
    }
  }
  function flagForm(id: string) {
    if (!signed) return null
    if (flag !== id)
      return (
        <button type="button" className="pt-quiet hub-flag" onClick={() => report(id)}>
          <Flag size={13} />
          {t('Báo cáo vi phạm')}
        </button>
      )
    return (
      <div className="wf-actions hub-report">
        <select
          aria-label={t('Lý do báo cáo')}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        >
          <option value="spam">{t('Nội dung rác')}</option>
          <option value="privacy">{t('Thông tin riêng tư')}</option>
          <option value="unsafe">{t('Nội dung nguy hiểm')}</option>
          <option value="other">{t('Khác')}</option>
        </select>
        <button
          className="pt-ghost"
          type="button"
          disabled={busy}
          onClick={() => void send('flag')}
        >
          {t('Gửi báo cáo')}
        </button>
        <button className="pt-quiet" type="button" onClick={() => report('')}>
          {t('Hủy')}
        </button>
      </div>
    )
  }
  if (row.visibility === 'device' || row.visibility === 'private' || !enabled) return null
  return (
    <section className="hub-reviews">
      <div className="hub-between">
        <h2>{t('Đánh giá')}</h2>
        {!row.builtIn && !row.mine && flagForm('template')}
      </div>
      <div className="hub-ratings">
        <div>
          <strong>{ratingLabel(t, row) || '—'}</strong>
          <div>{count ? t('{0} đánh giá', count) : t('Chưa có đánh giá')}</div>
        </div>
        <div>
          {[5, 4, 3, 2, 1].map((n) => (
            <button
              key={n}
              type="button"
              className="hub-hist"
              aria-pressed={filter === n}
              aria-label={t('{0} sao', n) + ' · ' + t('{0} đánh giá', row.stars[n - 1])}
              disabled={busy || (!row.stars[n - 1] && filter !== n)}
              onClick={() => void send('filter', n === filter ? 0 : n)}
            >
              <span>
                {n}
                <Star size={10} fill="currentColor" />
              </span>
              <span>
                <i style={{ width: (100 * row.stars[n - 1]) / (count || 1) + '%' }} />
              </span>
              <span>{row.stars[n - 1]}</span>
            </button>
          ))}
        </div>
      </div>
      {canReview && (
        <div className="hub-your-review">
          {!reviewing ? (
            <>
              <div className="hub-between">
                {row.myReview && <strong>{t('Đánh giá của bạn')}</strong>}
                <button
                  type="button"
                  className="pt-quiet"
                  disabled={busy}
                  onClick={() => {
                    setStars(row.myReview?.stars ?? 0)
                    write(row.myReview?.message ?? '')
                    highlight(0)
                    remove(false)
                    inform('')
                    show(true)
                  }}
                >
                  <Pencil size={14} />
                  {row.myReview ? t('Sửa đánh giá') : t('Đánh giá mẫu này')}
                </button>
              </div>
              {row.myReview && (
                <div>
                  <div className="hub-author-stars">
                    <span className="hub-starline" aria-label={t('{0} sao', row.myReview.stars)}>
                      {'★'.repeat(row.myReview.stars)}
                    </span>
                    <small>
                      {new Date(row.myReview.updated).toLocaleDateString(t.language)} · v
                      {row.myReview.revision}
                    </small>
                  </div>
                  {row.myReview.held && <small>{t('Đánh giá này đang chờ kiểm tra.')}</small>}
                  {row.myReview.message && <p>{row.myReview.message}</p>}
                </div>
              )}
            </>
          ) : (
            <>
              <div
                className="hub-star-pick"
                onPointerLeave={() => highlight(0)}
                role="group"
                aria-label={t('Chấm sao')}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    type="button"
                    key={n}
                    aria-label={t('{0} sao', n)}
                    aria-pressed={n === stars}
                    onPointerEnter={(e) => {
                      if (e.pointerType === 'mouse') highlight(n)
                    }}
                    disabled={busy}
                    onClick={() => {
                      setStars(n)
                      highlight(0)
                    }}
                  >
                    <Star size={26} fill={n <= (hover || stars) ? 'currentColor' : 'none'} />
                  </button>
                ))}
              </div>
              <label className="field">
                <span>{t('Điều gì hữu ích? Bạn muốn sửa gì?')}</span>
                <textarea
                  maxLength={600}
                  rows={3}
                  value={text}
                  onChange={(e) => write(e.target.value)}
                />
                <small>{t('Bình luận hiển thị công khai. Đừng nêu thông tin cá nhân.')}</small>
              </label>
              <div className="wf-actions">
                <button
                  type="button"
                  className="primary-action"
                  disabled={!stars || busy || removing}
                  onClick={() => void send('rate')}
                >
                  {t('Lưu đánh giá')}
                </button>
                <button
                  type="button"
                  className="pt-quiet"
                  disabled={busy}
                  onClick={() => show(false)}
                >
                  {t('Hủy')}
                </button>
                {row.myReview && (
                  <button
                    type="button"
                    className="pt-quiet"
                    disabled={busy}
                    onClick={() => remove(true)}
                  >
                    {t('Xóa đánh giá')}
                  </button>
                )}
              </div>
              {removing && (
                <div className="wf-actions">
                  <span>{t('Xóa đánh giá của bạn?')}</span>
                  <button
                    className="pt-quiet"
                    type="button"
                    disabled={busy}
                    onClick={() => remove(false)}
                  >
                    {t('Giữ lại')}
                  </button>
                  <button
                    className="pt-ghost"
                    type="button"
                    disabled={busy}
                    onClick={() => void send('unrate')}
                  >
                    {t('Xóa')}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
      {!signed ? (
        <button type="button" className="pt-quiet" onClick={signIn}>
          {t('Đăng nhập để đánh giá mẫu đã dùng')}
        </button>
      ) : !locked && !row.used ? (
        <p className="pt-hint">{t('Dùng mẫu này trước khi đánh giá.')}</p>
      ) : null}
      {info && <p role="status">{info}</p>}
      {filter > 0 && (
        <div className="hub-between hub-filter-note">
          <strong>{t('{0} sao', filter)}</strong>
          <button
            type="button"
            className="pt-link"
            disabled={busy}
            onClick={() => void send('filter', 0)}
          >
            {t('Tất cả')}
          </button>
        </div>
      )}
      {filter > 0 && !entries.length && (
        <p role="status" className="pt-hint">
          {t('Chưa có nhận xét nào khác ở mức này.')}
        </p>
      )}
      {entries.map((r) => (
        <article key={r.id}>
          <div className="hub-between">
            <span className="hub-starline">{'★'.repeat(r.stars)}</span>
            <small>
              {new Date(r.updated).toLocaleDateString(t.language)} · v{r.revision}
            </small>
          </div>
          <p>{r.message}</p>
          {flagForm(r.id)}
        </article>
      ))}
      {more && (
        <button
          type="button"
          disabled={busy}
          className="pt-quiet"
          onClick={() => void send('more')}
        >
          {t('Xem thêm')}
        </button>
      )}
    </section>
  )
}
