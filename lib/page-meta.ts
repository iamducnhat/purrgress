import { PUBLIC_SITE, REPOSITORY_URL } from './public-links.ts'
import type { Language } from './languages'

export const freeToolsName: Record<Language, string> = {
  en: 'Free tools',
  vi: 'Công cụ miễn phí',
  ja: '無料ツール',
  ko: '무료 도구',
  'zh-Hans': '免费工具',
  fr: 'Outils gratuits',
  es: 'Herramientas gratuitas',
  pt: 'Ferramentas gratuitas',
}
export const freeToolsHref = (lang: Language) =>
  './' +
  (lang === 'vi' ? 'vi/' : '') +
  'tools' +
  (process.env.NEXT_PUBLIC_PURRGRESS_HOSTED === '1' ? '' : '.html')
type Section = 'home' | 'pricing' | 'templates'
type Labels = Record<Section, [string, string]>
const copy: Record<Language, Labels> = {
  en: {
    home: [
      'Purrgress | Free project tracker with tasks and dependencies',
      'Paste a checklist or an AI plan, track work in your own units and see who has to wait if a deadline moves. Start in your browser without an account.',
    ],
    pricing: [
      'Purrgress pricing | Free, Pro and Team',
      'Compare project limits, team sizes and report links on Free, Pro and Team. Browser projects are free and need no account.',
    ],
    templates: [
      'Project templates and workflows | Purrgress',
      'Preview a project plan or a workflow, change the inputs and use your own copy in Purrgress. Browse examples and templates from the community.',
    ],
  },
  vi: {
    home: [
      'Purrgress | Theo dõi dự án miễn phí, không cần đăng nhập',
      'Dán danh sách công việc hoặc kế hoạch từ AI. Theo dõi từng phần đã làm và xem ai phải chờ nếu bạn dời hạn. Dùng ngay trên trình duyệt.',
    ],
    pricing: [
      'Bảng giá Purrgress | Free, Pro và Team',
      'So sánh số dự án, thành viên và liên kết báo cáo của từng gói. Dự án lưu trên trình duyệt luôn miễn phí.',
    ],
    templates: [
      'Mẫu dự án và quy trình | Purrgress',
      'Xem trước kế hoạch của Purrgress và cộng đồng. Thay thông tin trong mẫu rồi tạo bản riêng cho dự án hoặc công việc của bạn.',
    ],
  },
  ja: {
    home: [
      'Purrgress | ログイン不要の無料プロジェクト管理',
      'チェックリストやAIの計画を貼り付け、進捗や依存関係、締め切りを変更した場合の影響を確認できます。',
    ],
    pricing: [
      'Purrgress の料金 | Free・Pro・Team',
      'プロジェクト数、人数、共有リンク数をプラン別に比較できます。ブラウザ内の保存は無料です。',
    ],
    templates: [
      'プロジェクトとワークフローのテンプレート | Purrgress',
      'テンプレートを選んで入力内容を調整し、プレビューを確認して自分用のコピーを作成できます。',
    ],
  },
  ko: {
    home: [
      'Purrgress | 로그인 없이 무료로 프로젝트 관리',
      '체크리스트나 AI가 만든 계획을 붙여넣고 작업 진행 상황과 마감일 변경이 미치는 영향을 확인하세요.',
    ],
    pricing: [
      'Purrgress 요금 | Free, Pro, Team',
      '요금제별 프로젝트 수, 인원 및 보고서 링크를 비교하세요. 브라우저 저장은 무료입니다.',
    ],
    templates: [
      '프로젝트 및 워크플로 템플릿 | Purrgress',
      '템플릿을 미리 보고 원하는 값을 입력해 나만의 프로젝트나 워크플로를 만들어 보세요.',
    ],
  },
  'zh-Hans': {
    home: [
      'Purrgress | 免费跟踪项目进度，无需登录',
      '粘贴清单或 AI 生成的计划，跟踪每项任务的进度，查看调整截止日期会影响哪些人。',
    ],
    pricing: [
      'Purrgress 价格 | Free、Pro 和 Team',
      '比较各套餐的项目数、团队人数和报告链接数量。在浏览器中保存项目始终免费。',
    ],
    templates: [
      '项目与工作流模板 | Purrgress',
      '预览官方及社区的项目与工作流模板，修改输入内容并创建自己的副本。',
    ],
  },
  fr: {
    home: [
      'Purrgress | Suivi de projet gratuit sans compte',
      'Collez une liste ou un plan préparé par une IA. Suivez les tâches et vérifiez qui devra attendre si une date change.',
    ],
    pricing: [
      'Tarifs Purrgress | Free, Pro et Team',
      'Comparez le nombre de projets, de membres et de liens de rapport. Les projets dans le navigateur restent gratuits.',
    ],
    templates: [
      'Modèles de projet et processus | Purrgress',
      'Découvrez les modèles de Purrgress et de sa communauté, personnalisez les champs et créez votre copie.',
    ],
  },
  es: {
    home: [
      'Purrgress | Seguimiento de proyectos gratis y sin cuenta',
      'Pega una lista o un plan de IA, registra el avance de tus tareas y descubre a quién afecta un cambio de fecha.',
    ],
    pricing: [
      'Precios de Purrgress | Free, Pro y Team',
      'Compara los límites de proyectos, personas y enlaces a informes. Guardar proyectos en el navegador es gratis.',
    ],
    templates: [
      'Plantillas de proyectos y flujos de trabajo | Purrgress',
      'Explora las plantillas de Purrgress y de la comunidad. Revisa los pasos, cambia los datos y crea una copia.',
    ],
  },
  pt: {
    home: [
      'Purrgress | Acompanhe projetos de graça e sem conta',
      'Cole uma lista ou um plano de IA, acompanhe o progresso das tarefas e veja quem precisa esperar se um prazo mudar.',
    ],
    pricing: [
      'Preços do Purrgress | Free, Pro e Team',
      'Compare os limites de projetos, pessoas e links de relatório. Salvar projetos no navegador é grátis.',
    ],
    templates: [
      'Modelos de projetos e fluxos de trabalho | Purrgress',
      'Veja modelos do Purrgress e da comunidade, personalize os campos e crie sua própria cópia.',
    ],
  },
}

export function pageMeta(section: Section, language: Language) {
  const [title, description] = copy[language][section]
  return { title, description, url: PUBLIC_SITE + (section === 'home' ? '' : section) }
}

const author = {
  '@type': 'Person',
  '@id': 'https://ducnhatnguyen.id.vn/#person',
  name: 'Nguyen Duc Nhat',
  url: 'https://ducnhatnguyen.id.vn/',
  sameAs: ['https://github.com/iamducnhat'],
}
const siteId = PUBLIC_SITE + '#website'
const appId = PUBLIC_SITE + '#app'
export function structuredPage({
  title,
  description,
  url,
  language,
  kind,
  parent,
  trail,
  lists,
  image,
}: {
  title: string
  description: string
  url: string
  language: string
  kind: 'home' | 'article' | 'collection' | 'page' | 'tool' | 'template'
  parent?: [string, string]
  trail?: string
  lists?: { name: string; items: { name: string; url: string }[] }[]
  image?: string
}) {
  const nodes: object[] = []
  const home = kind === 'home'
  if (home) {
    nodes.push(
      author,
      {
        '@type': 'WebSite',
        '@id': siteId,
        url: PUBLIC_SITE,
        name: 'Purrgress',
        alternateName: 'Purrgress.app',
        publisher: { '@id': author['@id'] },
        inLanguage: Object.keys(copy),
      },
      {
        '@type': ['SoftwareApplication', 'WebApplication'],
        '@id': appId,
        name: 'Purrgress',
        url: PUBLIC_SITE,
        description,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        author: { '@id': author['@id'] },
        sameAs: [REPOSITORY_URL],
        inLanguage: Object.keys(copy),
        image: PUBLIC_SITE + 'purrgress-share.jpg',
        screenshot: PUBLIC_SITE + 'purrgress-task-list.jpg',
        // The local tracker is free. Never invent an aggregate rating or a review.
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD', url: PUBLIC_SITE + 'pricing' },
      },
    )
  } else {
    const parts = [['Purrgress', PUBLIC_SITE], ...(parent ? [parent] : []), [trail || title, url]]
    nodes.push({
      '@type': 'BreadcrumbList',
      '@id': url + '#breadcrumbs',
      itemListElement: parts.map(([name, item], i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name,
        item,
      })),
    })
  }
  const article = kind === 'article'
  nodes.push({
    '@type': article ? 'Article' : kind === 'collection' ? 'CollectionPage' : 'WebPage',
    '@id': url + (article ? '#article' : '#page'),
    url,
    name: title,
    description,
    inLanguage: language,
    isPartOf: { '@id': siteId },
    image: image || PUBLIC_SITE + 'purrgress-share.jpg',
    ...(home ? { mainEntity: { '@id': appId } } : { about: { '@id': appId } }),
    ...(kind === 'collection' && lists?.length
      ? {
          mainEntity: lists.map(({ name, items }) => ({
            '@type': 'ItemList',
            name,
            numberOfItems: items.length,
            itemListElement: items.map(({ name, url }, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              name,
              url,
            })),
          })),
        }
      : {}),
    ...(article ? { headline: trail || title, mainEntityOfPage: url, author } : {}),
    ...(!home && !article ? { breadcrumb: { '@id': url + '#breadcrumbs' } } : {}),
  })
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': nodes }).replaceAll('<', '\\u003c')
}

export function syncPageMeta(stage: string, language: Language, projectsLabel: string) {
  const section = stage === 'pricing' || stage === 'templates' ? stage : 'home'
  const meta = pageMeta(section, language)
  const title =
    stage === 'projects' ? projectsLabel + ' · Purrgress' : stage === section ? meta.title : 'Purrgress'
  document.title = title
  const set = (name: string, value: string) =>
    document.querySelector('meta[' + name + ']')?.setAttribute('content', value)
  set('name="description"', meta.description)
  if (!document.querySelector('meta[name="purrgress-hosted"],meta[name="purrgress-mirror"]')) return
  const visible = stage === section
  const robots = document.querySelector('meta[name="robots"]')
  if (visible) robots?.remove()
  else if (!robots) {
    const tag = document.createElement('meta')
    tag.name = 'robots'
    tag.content = 'noindex,nofollow,noarchive'
    document.head.append(tag)
  }
  const canonical = document.querySelector('link[rel="canonical"]')
  const graph = document.querySelector<HTMLScriptElement>('script[data-page-graph]')
  if (!visible) {
    canonical?.remove()
    graph?.remove()
    return
  }
  const link = canonical ?? document.createElement('link')
  link.setAttribute('rel', 'canonical')
  link.setAttribute('href', meta.url)
  if (!canonical) document.head.append(link)
  for (const [name, value] of Object.entries(meta)) {
    const property = 'og:' + name
    if (!document.querySelector('meta[property="' + property + '"]')) {
      const tag = document.createElement('meta')
      tag.setAttribute('property', property)
      document.head.append(tag)
    }
    set('property="' + property + '"', value)
  }
  const script = graph ?? document.createElement('script')
  script.type = 'application/ld+json'
  script.dataset.pageGraph = ''
  script.textContent = structuredPage({
    ...meta,
    language,
    kind: section === 'home' ? 'home' : section === 'templates' ? 'collection' : 'page',
  })
  if (!graph) document.head.append(script)
}
