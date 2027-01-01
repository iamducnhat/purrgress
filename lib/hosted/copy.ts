import type { Language } from '../languages.ts'

export const hostedCopy = {
  en: {
    connect: 'Connect an AI agent',
    setup:
      'Add this address as a remote MCP server with Streamable HTTP. Ask your agent to check a plan and send you a review link.',
    handling:
      'The agent sends the plan to Purrgress. It can read only the data you share. Drafts stay encrypted for two hours. Anyone with the link can open them.',
    copy: 'Copy MCP address',
    copied: 'Address copied',
    privacy: 'Usage data',
    summary:
      'Purrgress counts visits, actions and errors. Project content and search terms stay out of these counts.',
    more: 'What gets sent?',
    retention: 'Totals already recorded can remain after you turn this off.',
    counts:
      'Purrgress counts visits by source, project creation, imports, progress updates, action searches, invitations, shared reports, plan choices and errors. If you edit on another day, it also records a range such as 2 to 6 days since the last save.',
    explain:
      'Counts exclude search text, project content, files, links, payment details and user IDs. You can change your choice at any time.',
    leaveOff: 'Keep off',
    allow: 'Allow',
    blocked: 'Your browser has asked us to keep tracking off.',
    failed: 'Couldn’t save this choice.',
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
      'AI gửi kế hoạch đến Purrgress và chỉ đọc được phần bạn chia sẻ. Bản nháp được mã hóa và lưu trong hai giờ. Ai có đường dẫn cũng mở được bản nháp.',
    copy: 'Chép địa chỉ MCP',
    copied: 'Đã chép địa chỉ',
    privacy: 'Dữ liệu sử dụng',
    summary:
      'Purrgress đếm lượt xem, thao tác và lỗi. Thống kê không chứa nội dung dự án hay từ khóa.',
    more: 'Dữ liệu nào được gửi?',
    retention: 'Khi bạn tắt, Purrgress có thể giữ những số liệu đã cộng trước đó.',
    counts:
      'Purrgress đếm lượt truy cập theo nguồn, tạo dự án, nhập tệp, cập nhật tiến độ, tìm thao tác, mời thành viên, chia sẻ báo cáo, chọn gói và số lần gặp lỗi. Nếu bạn sửa dự án vào ngày khác, Purrgress còn ghi khoảng cách giữa hai lần lưu, chẳng hạn từ 2 đến 6 ngày.',
    explain:
      'Không gửi từ khóa, nội dung dự án, tệp, liên kết, thông tin thanh toán hay mã người dùng vào thống kê này. Bạn có thể đổi ý bất cứ lúc nào.',
    leaveOff: 'Giữ tắt',
    allow: 'Cho phép',
    blocked: 'Trình duyệt của bạn đã yêu cầu tắt theo dõi.',
    failed: 'Chưa lưu được lựa chọn.',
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
      'L’agent envoie le plan à Purrgress et ne peut lire que les données partagées. Les brouillons restent chiffrés pendant deux heures. Toute personne disposant du lien peut les consulter.',
    copy: 'Copier l’adresse MCP',
    copied: 'Adresse copiée',
    privacy: 'Données d’usage',
    summary:
      'Purrgress compte les visites, actions et erreurs, sans le contenu des projets ni vos recherches.',
    more: 'Quelles données ?',
    retention: 'Les totaux déjà calculés peuvent être conservés après la désactivation.',
    counts:
      'Purrgress compte les visites par source, les créations de projets, les imports, les mises à jour, les recherches d’actions, les invitations, les partages de rapports, les choix de forfait et les erreurs. Si vous modifiez un projet un autre jour, Purrgress note aussi le délai depuis la dernière sauvegarde, par exemple 2 à 6 jours.',
    explain:
      'Les décomptes excluent les mots recherchés, le contenu des projets, les fichiers, les liens, les données de paiement et les identifiants. Vous pouvez changer d’avis à tout moment.',
    leaveOff: 'Laisser désactivé',
    allow: 'Autoriser',
    blocked: 'Votre navigateur demande de désactiver le suivi.',
    failed: 'Choix non enregistré.',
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
      'El agente envía el plan a Purrgress y solo puede leer lo que compartes. Los borradores se guardan cifrados durante dos horas. Quien tenga el enlace puede abrirlos.',
    copy: 'Copiar dirección MCP',
    copied: 'Dirección copiada',
    privacy: 'Datos de uso',
    summary:
      'Purrgress cuenta visitas, acciones y errores. Excluye las búsquedas y el contenido del proyecto.',
    more: '¿Qué se envía?',
    retention: 'Al desactivar esta opción, se pueden conservar los totales ya calculados.',
    counts:
      'Purrgress cuenta las visitas por origen, los proyectos creados, las importaciones, las actualizaciones de progreso, las búsquedas de acciones, las invitaciones, los informes compartidos, los planes elegidos y los errores. Si editas otro día, también registra el tiempo aproximado desde el último guardado, por ejemplo, de 2 a 6 días.',
    explain:
      'Los recuentos excluyen palabras buscadas, contenido de proyectos, archivos, enlaces, datos de pago e identificadores de usuario. Puedes cambiar de opinión cuando quieras.',
    leaveOff: 'Dejar desactivado',
    allow: 'Permitir',
    blocked: 'Tu navegador ha pedido que desactivemos el seguimiento.',
    failed: 'No se guardó tu elección.',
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
      'O agente envia o plano ao Purrgress e só pode ler o que você compartilha. Os rascunhos ficam criptografados por duas horas. Quem tiver o link pode abri-los.',
    copy: 'Copiar endereço MCP',
    copied: 'Endereço copiado',
    privacy: 'Dados de uso',
    summary:
      'O Purrgress conta visitas, ações e erros. Não inclui o texto das buscas nem o conteúdo dos projetos.',
    more: 'O que é enviado?',
    retention: 'Os totais já calculados podem ser mantidos após a desativação.',
    counts:
      'O Purrgress conta visitas por origem, projetos criados, importações, atualizações de progresso, buscas de ações, convites, relatórios compartilhados, planos escolhidos e erros. Se você editar o projeto em outro dia, o Purrgress também registra o intervalo aproximado desde a última vez que você salvou, por exemplo, de 2 a 6 dias.',
    explain:
      'A contagem exclui termos de busca, conteúdo dos projetos, arquivos, links, dados de pagamento e identificadores. Você pode mudar de ideia quando quiser.',
    leaveOff: 'Manter desativado',
    allow: 'Permitir',
    blocked: 'Seu navegador pediu para desativar o rastreamento.',
    failed: 'Não foi possível salvar.',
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
      'エージェントは計画を Purrgress に送り、共有したデータだけを読み取れます。下書きは暗号化され、2時間保存されます。リンクを知っている人は誰でも開けます。',
    copy: 'MCPアドレスをコピー',
    copied: 'コピーしました',
    privacy: '利用状況',
    summary:
      'Purrgress は訪問数、操作、エラーを集計します。検索語やプロジェクトの内容は含みません。',
    more: '送信するデータ',
    retention: 'オフにした後も、集計済みの数値が残る場合があります。',
    counts:
      '訪問元別のアクセス数、プロジェクトの作成、読み込み、進捗の更新、操作の検索、招待、レポートの共有、プランの選択、エラーの回数を集計します。別の日に編集した場合は、前回の保存から何日たったかも「2〜6日」のような範囲で記録します。',
    explain:
      '検索語、プロジェクトの内容、ファイル、リンク、支払い情報、ユーザーIDは集計に含まれません。いつでも設定を変更できます。',
    leaveOff: 'オフのままにする',
    allow: '許可する',
    blocked: 'ブラウザーの設定により追跡は無効です。',
    failed: '設定を保存できませんでした。',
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
      '에이전트는 계획을 Purrgress에 보내고 내가 공유한 데이터만 읽을 수 있습니다. 초안은 암호화되어 두 시간 동안 저장됩니다. 링크가 있는 사람은 누구나 열어 볼 수 있습니다.',
    copy: 'MCP 주소 복사',
    copied: '주소를 복사했습니다',
    privacy: '사용 데이터',
    summary:
      'Purrgress는 방문, 작업, 오류 횟수를 집계합니다. 검색어나 프로젝트 내용은 포함하지 않습니다.',
    more: '어떤 정보를 보내나요?',
    retention: '집계를 꺼도 이미 합산된 수치는 남을 수 있습니다.',
    counts:
      '유입 경로별 방문, 프로젝트 생성, 가져오기, 진행 상황 업데이트, 작업 검색, 초대, 보고서 공유, 요금제 선택, 오류 횟수를 집계해요. 다른 날에 편집하면 마지막 저장 후 지난 기간도 ‘2~6일’처럼 구간으로 기록해요.',
    explain:
      '검색어, 프로젝트 내용, 파일, 링크, 결제 정보, 사용자 ID는 집계하지 않아요. 언제든지 선택을 바꿀 수 있어요.',
    leaveOff: '계속 끄기',
    allow: '허용',
    blocked: '브라우저 설정에 따라 추적을 사용하지 않습니다.',
    failed: '선택을 저장하지 못했습니다.',
    teaser: 'MCP 에이전트가 보낸 계획을 검토한 뒤 이 브라우저에 저장하세요.',
    turnOff: '끄기',
    on: '켜짐',
    off: '꺼짐',
  },
  'zh-Hans': {
    connect: '连接 AI 智能体',
    setup: '将此地址添加为远程 MCP 服务器，选择 Streamable HTTP。请智能体检查计划并发送审核链接。',
    handling:
      '智能体会将计划发送给 Purrgress，只能读取你分享的数据。草稿将加密保存两小时，任何持有链接的人都可以打开。',
    copy: '复制 MCP 地址',
    copied: '地址已复制',
    privacy: '使用数据',
    summary: 'Purrgress 统计访问、操作及错误次数，不包含搜索词和项目内容。',
    more: '发送哪些数据？',
    retention: '关闭后，已汇总的数字可能会保留。',
    counts:
      'Purrgress 统计各来源的访问量，以及创建项目、导入、更新进度、搜索操作、邀请成员、分享报告、选择方案和出错的次数。如果你在另一天编辑项目，还会记录距上次保存的大致时间，例如 2 至 6 天。',
    explain: '不统计搜索词、项目内容、文件、链接、付款详情或用户 ID。你随时可以更改选择。',
    leaveOff: '保持关闭',
    allow: '允许',
    blocked: '浏览器已要求关闭跟踪。',
    failed: '无法保存设置。',
    teaser: '先审核 MCP 智能体发来的计划，再将其保存到此浏览器。',
    turnOff: '关闭统计',
    on: '已开启',
    off: '已关闭',
  },
} satisfies Record<Language, Record<string, string>>
