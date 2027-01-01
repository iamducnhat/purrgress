import NightCover from './NightCover'
import { useLanguage } from '@/components/Language'
import { Play, ArrowRight, Plus, BookOpen, FileUp, FolderClosed } from 'lucide-react'
type Props = {
  onImport: () => void
  quickDraft: boolean
  onTemplates: () => void
  returning: boolean
  onProjects: () => void
  onNew: () => void
  film: () => void
  onResume?: () => void
  onResumeTrial?: () => void
}
export default function Home({
  returning,
  onProjects,
  onNew,
  film,
  onResume,
  onResumeTrial,
  quickDraft,
  onImport,
  onTemplates,
}: Props) {
  const tr = useLanguage()
  const [before, emphasis, afterWord, lead] = (
    {
      en: ['Start with ', 'one task', '.', 'Split it into steps and keep your progress.'],
      vi: ['Bắt đầu từ ', 'một việc', '.', 'Chia nhỏ việc đang làm. Phần đã xong vẫn được tính.'],
      'zh-Hans': ['从', '一件事', '开始。', '中途加步骤，做过的工作依然算数。'],
      ja: ['', 'ひとつのタスク', 'から。', '途中で手順を増やしても、進めた分はそのままです。'],
      ko: ['', '할 일 하나', '로 시작하세요.', '단계를 더해도 이미 한 일은 그대로 남아요.'],
      es: ['Empieza con ', 'una tarea', '.', 'Añade pasos sin perder lo hecho.'],
      pt: ['Comece com ', 'uma tarefa', '.', 'Inclua uma etapa sem recomeçar.'],
      fr: ['Commencez par ', 'une tâche', '.', 'Ajoutez une étape sans tout refaire.'],
    } as const
  )[tr.language]
  return (
    <section className="pt-welcome pc-opening">
      <div className="pc-jacket">
        <div className="pt-hello">
          <div className="pg-greeting">
            <h1>
              {before}
              <span className="pc-pencil">
                {emphasis}
                <svg aria-hidden="true" viewBox="0 0 206 18" preserveAspectRatio="none">
                  <path
                    fill="currentColor"
                    d="M2 13Q51 1 113 2T204 10Q207 13 200 13Q122 2 9 16L1 16Z"
                  />
                </svg>
              </span>
              {afterWord}
            </h1>
          </div>
          <p>{lead}</p>
          <div className="pg-returning">
            {returning && (
              <button type="button" className="primary-action" onClick={onProjects}>
                <FolderClosed size={16} /> {tr('Dự án của bạn')} <ArrowRight size={16} />
              </button>
            )}
            <button
              type="button"
              className={returning ? 'pt-quiet' : 'primary-action'}
              aria-haspopup="dialog"
              onClick={onNew}
            >
              <Plus size={16} /> {quickDraft ? tr('Tiếp tục tạo dự án') : tr('Tạo dự án')}
            </button>
            {onResume && (
              <button type="button" className="pt-link" onClick={onResume}>
                {tr('Tiếp tục bản nháp')}
              </button>
            )}
            <button
              type="button"
              className="pt-quiet pc-play"
              aria-haspopup="dialog"
              onClick={film}
            >
              <Play size={16} fill="currentColor" />
              {tr('Xem và thử')} <span>0:24</span>
            </button>
          </div>
          <div className="pg-start-links">
            {onResumeTrial && (
              <button type="button" className="pt-link" onClick={onResumeTrial}>
                {tr('Tiếp tục bản thử')}
                <ArrowRight size={15} />
              </button>
            )}
            <button type="button" className="pt-link" onClick={onImport}>
              <FileUp size={16} />
              {tr('Dán danh sách')}
            </button>
            <button type="button" className="pt-link" onClick={onTemplates}>
              <BookOpen size={16} /> {tr('Mẫu')}
            </button>
          </div>
        </div>
        <div className="pc-daybreak">
          <NightCover spread />
        </div>
      </div>
    </section>
  )
}
