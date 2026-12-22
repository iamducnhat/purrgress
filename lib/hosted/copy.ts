import type { Language } from '../languages.ts'

export const hostedCopy = {
  en: {
    connect: 'Connect an AI agent',
    setup:
      'Add this address as a remote MCP server with Streamable HTTP. Ask your agent to check a plan and send you a review link.',
    handling:
      'Your agent sends the plan to Purrgress. A proposed draft is stored encrypted for two hours. Anyone with the link can review it. Your agent can’t see saved boards.',
    copy: 'Copy MCP address',
    copied: 'Address copied',
    privacy: 'Usage data',
    heading: 'Help improve Purrgress',
    counts:
      'Count visits and projects by referral source, JSON imports, first edits, task progress, feature use and read or save errors. If you edit on another day, share a rough range of days since the last save.',
    explain:
      'Your project text, files and links stay out of these counts. No visitor IDs. You can change this choice at any time.',
    leaveOff: 'Leave off',
    allow: 'Allow counts',
    blocked: 'Your browser has asked us to keep tracking off.',
    failed: 'This browser couldn’t save your choice.',
    teaser: 'Review a plan from an MCP agent before saving it in this browser.',
    turnOff: 'Turn off',
    on: 'On',
    off: 'Off',
  },
  vi: {
    connect: 'Kết nối với AI qua MCP',
    setup:
      'Thêm địa chỉ này vào ứng dụng AI dưới dạng máy chủ MCP từ xa, chọn Streamable HTTP. Nhờ AI kiểm tra kế hoạch rồi gửi bạn đường dẫn để duyệt.',
    handling:
      'AI gửi kế hoạch đến Purrgress. Bản nháp được mã hóa và lưu trong hai giờ. Ai có đường dẫn cũng mở được bản nháp. AI không xem được các bảng bạn đã lưu.',
    copy: 'Chép địa chỉ MCP',
    copied: 'Đã chép địa chỉ',
    privacy: 'Dữ liệu sử dụng',
    heading: 'Giúp Purrgress tốt hơn',
    counts:
      'Đếm lượt truy cập và tạo dự án theo nguồn, lần nhập JSON, lần sửa đầu tiên, tiến độ, tính năng đã dùng và lỗi đọc hoặc lưu. Khi bạn sửa bảng vào ngày khác, chỉ gửi khoảng cách giữa hai lần lưu theo nhóm ngày.',
    explain:
      'Các số đếm này không kèm mã nhận dạng người dùng, nội dung dự án, tệp hay đường dẫn. Bạn có thể đổi lựa chọn bất cứ lúc nào.',
    leaveOff: 'Giữ tắt',
    allow: 'Cho phép đếm',
    blocked: 'Trình duyệt của bạn đã yêu cầu tắt theo dõi.',
    failed: 'Trình duyệt chưa lưu được lựa chọn của bạn.',
    teaser: 'Nhận kế hoạch từ AI qua MCP và duyệt trước khi lưu trên trình duyệt này.',
    turnOff: 'Tắt',
    on: 'Bật',
    off: 'Tắt',
  },
  fr: {
    connect: 'Connecter un agent IA',
    setup:
      'Ajoutez cette adresse comme serveur MCP distant avec Streamable HTTP. Demandez à votre agent de vérifier un plan et de vous envoyer le lien de révision.',
    handling:
      'L’agent envoie le plan à Purrgress. Le brouillon est chiffré et conservé deux heures. Toute personne disposant du lien peut le consulter. L’agent ne voit pas vos tableaux enregistrés.',
    copy: 'Copier l’adresse MCP',
    copied: 'Adresse copiée',
    privacy: 'Données d’usage',
    heading: 'Aider à améliorer Purrgress',
    counts:
      'Compter les visites et projets par source, les imports JSON, les premières modifications, la progression des tâches, les fonctions utilisées et les erreurs de lecture ou d’enregistrement. Si vous revenez modifier un tableau, seul un intervalle en jours est transmis.',
    explain:
      'Ces chiffres excluent les identifiants, le contenu des projets, les fichiers et les liens. Vous pouvez changer d’avis à tout moment.',
    leaveOff: 'Laisser désactivé',
    allow: 'Autoriser le décompte',
    blocked: 'Votre navigateur demande de désactiver le suivi.',
    failed: 'Impossible d’enregistrer votre choix dans ce navigateur.',
    teaser: 'Vérifiez le plan proposé par un agent MCP avant de l’enregistrer dans ce navigateur.',
    turnOff: 'Désactiver',
    on: 'Activé',
    off: 'Désactivé',
  },
  es: {
    connect: 'Conectar un agente de IA',
    setup:
      'Añade esta dirección como servidor MCP remoto con Streamable HTTP. Pide a tu agente que revise un plan y te envíe un enlace para comprobarlo.',
    handling:
      'Tu agente envía el plan a Purrgress. El borrador se guarda cifrado durante dos horas. Quien tenga el enlace puede verlo. Tu agente no puede ver los tableros guardados.',
    copy: 'Copiar dirección MCP',
    copied: 'Dirección copiada',
    privacy: 'Datos de uso',
    heading: 'Ayuda a mejorar Purrgress',
    counts:
      'Contar visitas y proyectos por origen, importaciones JSON, primeras ediciones, progreso, funciones usadas y errores de lectura o guardado. Si vuelves a editar otro día, solo se envía un rango de días entre guardados.',
    explain:
      'Los recuentos excluyen identificadores, texto de los proyectos, archivos y enlaces. Puedes cambiar de opinión en cualquier momento.',
    leaveOff: 'Dejar desactivado',
    allow: 'Permitir recuentos',
    blocked: 'Tu navegador ha pedido que desactivemos el seguimiento.',
    failed: 'Este navegador no pudo guardar tu elección.',
    teaser: 'Revisa el plan de un agente MCP antes de guardarlo en este navegador.',
    turnOff: 'Desactivar',
    on: 'Activado',
    off: 'Desactivado',
  },
  pt: {
    connect: 'Conectar um agente de IA',
    setup:
      'Adicione este endereço como servidor MCP remoto usando Streamable HTTP. Peça ao agente que verifique um plano e envie um link para revisão.',
    handling:
      'O agente envia o plano ao Purrgress. O rascunho fica criptografado por duas horas. Quem tiver o link poderá vê-lo. O agente não vê seus quadros salvos.',
    copy: 'Copiar endereço MCP',
    copied: 'Endereço copiado',
    privacy: 'Dados de uso',
    heading: 'Ajude a melhorar o Purrgress',
    counts:
      'Conte visitas e projetos por origem, importações JSON, primeiras edições, progresso, recursos usados e erros de leitura ou gravação. Se editar o quadro em outro dia, enviamos apenas uma faixa de dias entre as duas gravações.',
    explain:
      'As contagens excluem identificadores, textos de projetos, arquivos e links. Você pode mudar de ideia a qualquer momento.',
    leaveOff: 'Manter desativado',
    allow: 'Permitir contagem',
    blocked: 'Seu navegador pediu para desativar o rastreamento.',
    failed: 'O navegador não conseguiu salvar sua escolha.',
    teaser: 'Revise um plano de um agente MCP antes de salvá-lo neste navegador.',
    turnOff: 'Desativar',
    on: 'Ativado',
    off: 'Desativado',
  },
  ja: {
    connect: 'AIエージェントと接続',
    setup:
      'このアドレスをリモートMCPサーバーとして追加し、Streamable HTTP を選びます。計画をチェックして確認用リンクを送るよう、エージェントに依頼してください。',
    handling:
      'エージェントから Purrgress に計画が送信されます。下書きは暗号化され、2時間保存されます。リンクを知っている人は誰でも下書きを確認できます。エージェントは保存済みのボードを閲覧できません。',
    copy: 'MCPアドレスをコピー',
    copied: 'コピーしました',
    privacy: '利用状況',
    heading: 'Purrgress の改善に協力する',
    counts:
      '訪問と作成したプロジェクトの流入元、JSON の読み込み、初回編集、タスクの進捗、使った機能、読み込み・保存エラーを集計します。別の日に編集した場合は、前回の保存から何日たったかを範囲で送ります。',
    explain:
      'ユーザーID、プロジェクトの内容、ファイル、リンクは集計に含まれません。設定はいつでも変更できます。',
    leaveOff: 'オフのままにする',
    allow: '集計を許可',
    blocked: 'ブラウザーの設定により追跡は無効です。',
    failed: 'このブラウザーでは設定を保存できませんでした。',
    teaser: 'MCPエージェントの計画を確認してから、このブラウザーに保存できます。',
    turnOff: 'オフにする',
    on: 'オン',
    off: 'オフ',
  },
  ko: {
    connect: 'AI 에이전트 연결',
    setup:
      '이 주소를 원격 MCP 서버로 추가하고 Streamable HTTP를 선택하세요. 에이전트에게 계획을 점검하고 검토 링크를 보내 달라고 요청하세요.',
    handling:
      '에이전트가 계획을 Purrgress에 보냅니다. 초안은 암호화되어 두 시간 동안 저장됩니다. 링크가 있는 사람은 누구나 초안을 볼 수 있습니다. 에이전트는 저장된 보드를 볼 수 없습니다.',
    copy: 'MCP 주소 복사',
    copied: '주소를 복사했습니다',
    privacy: '사용 데이터',
    heading: 'Purrgress 개선에 참여하기',
    counts:
      '방문과 프로젝트 생성 경로, JSON 가져오기, 첫 수정, 작업 진행 상황, 사용한 기능과 읽기 또는 저장 오류를 집계합니다. 다른 날에 다시 수정하면 이전 저장 이후 며칠이 지났는지 범위로만 보냅니다.',
    explain:
      '사용자 ID, 프로젝트 내용, 파일, 링크는 집계에 포함하지 않습니다. 언제든지 설정을 바꿀 수 있습니다.',
    leaveOff: '계속 끄기',
    allow: '집계 허용',
    blocked: '브라우저 설정에 따라 추적을 사용하지 않습니다.',
    failed: '브라우저에 선택 사항을 저장하지 못했습니다.',
    teaser: 'MCP 에이전트가 보낸 계획을 검토한 뒤 이 브라우저에 저장하세요.',
    turnOff: '끄기',
    on: '켜짐',
    off: '꺼짐',
  },
  'zh-Hans': {
    connect: '连接 AI 智能体',
    setup: '将此地址添加为远程 MCP 服务器，选择 Streamable HTTP。请智能体检查计划并发送审核链接。',
    handling:
      '智能体会将计划发送给 Purrgress。草稿会加密保存两小时。任何拥有链接的人都可以查看草稿。智能体无法查看已保存的看板。',
    copy: '复制 MCP 地址',
    copied: '地址已复制',
    privacy: '使用数据',
    heading: '帮助改进 Purrgress',
    counts:
      '按来源统计访问和新建项目的次数，以及 JSON 导入、首次编辑、任务进度、功能使用和读写错误。若在另一天编辑看板，只发送距上次保存的大致天数范围。',
    explain: '统计不含用户标识、项目内容、文件或链接。你可以随时更改选择。',
    leaveOff: '保持关闭',
    allow: '允许统计',
    blocked: '浏览器已要求关闭跟踪。',
    failed: '此浏览器无法保存你的选择。',
    teaser: '先审核 MCP 智能体发来的计划，再将其保存到此浏览器。',
    turnOff: '关闭统计',
    on: '已开启',
    off: '已关闭',
  },
} satisfies Record<Language, Record<string, string>>
