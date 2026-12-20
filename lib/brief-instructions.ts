import type { Language } from './languages'

// The heading also identifies the fill-in field in the downloadable prompt.
// Preserve the rest of the prompt when inserting a prepared brief.
export const briefHeadings: Record<Language, string> = {
  vi: 'BRIEF CỦA TÔI',
  en: 'MY BRIEF',
  fr: 'MON PROJET',
  es: 'MI PROYECTO',
  pt: 'MEU PROJETO',
  ja: 'プロジェクトの概要',
  ko: '내 프로젝트',
  'zh-Hans': '我的项目',
}

export const briefInstructions: Record<Language, string> = {
  vi: 'Giữ nguyên project, periods, people, goals, các mốc đã chốt và mọi ID. Bổ sung tasks và liên kết taskIds tương ứng trong milestones dựa trên kết quả cần giao. Không tự thêm người. Để assigneeIds là [] nếu people trống. Nếu các ràng buộc khiến kế hoạch không khả thi, hãy hỏi lại trước khi tạo tệp. Viết theo project.language. Dùng schemaVersion "1.1" nếu có subtasks. Chỉ trả về Project Plan, bỏ constraints và sourceExcerpts.',
  en: 'Keep project, periods, people, goals, agreed milestones and all IDs intact. Add tasks and connect them to milestones through taskIds. Do not add people. Use [] for assigneeIds if people is empty. Ask before generating the file if the constraints make delivery impossible. Write in project.language. Use schemaVersion "1.1" for subtasks. Return only the Project Plan without constraints or sourceExcerpts.',
  fr: 'Garde project, periods, people, goals, les jalons validés et tous les ID. Ajoute les tâches et relie-les aux jalons par taskIds. N’ajoute personne. Si people est vide, utilise [] dans assigneeIds. Si les contraintes empêchent la livraison, demande une précision avant de créer le fichier. Rédige dans la langue de project.language. Utilise schemaVersion "1.1" pour subtasks. Renvoie uniquement le Project Plan sans constraints ni sourceExcerpts.',
  es: 'Conserva project, periods, people, goals, los hitos acordados y todos los ID. Añade las tareas y vincúlalas a los hitos mediante taskIds. No añadas personas. Si people está vacío, usa [] en assigneeIds. Si las restricciones impiden la entrega, pregunta antes de crear el archivo. Escribe en el idioma de project.language. Usa schemaVersion "1.1" para subtasks. Devuelve solo el Project Plan sin constraints ni sourceExcerpts.',
  pt: 'Mantenha project, periods, people, goals, os marcos aprovados e todos os IDs. Acrescente as tarefas e ligue-as aos marcos por taskIds. Não acrescente pessoas. Se people estiver vazio, use [] em assigneeIds. Se as restrições impedirem a entrega, pergunte antes de criar o arquivo. Escreva no idioma de project.language. Use schemaVersion "1.1" para subtasks. Retorne somente o Project Plan sem constraints nem sourceExcerpts.',
  ja: 'project、periods、people、goals、合意済みのマイルストーンとすべての ID をそのまま保持してください。必要な tasks を追加し、taskIds でマイルストーンと結び付けてください。人を追加せず、people が空なら assigneeIds を [] にしてください。制約上実現できなければ事前に質問してください。project.language の言語を使い、subtasks があれば schemaVersion は "1.1" にします。constraints と sourceExcerpts を含めず Project Plan だけを返してください。',
  ko: 'project, periods, people, goals, 합의한 마일스톤과 모든 ID를 유지하세요. 필요한 tasks를 추가하고 taskIds로 마일스톤에 연결하세요. 사람을 추가하지 말고 people이 비어 있으면 assigneeIds에 []를 쓰세요. 제약으로 계획을 실행할 수 없다면 파일을 만들기 전에 물어보세요. project.language에 지정한 언어를 쓰고 subtasks가 있으면 schemaVersion을 "1.1"로 하세요. constraints와 sourceExcerpts를 제외하고 Project Plan만 반환하세요.',
  'zh-Hans':
    '保留 project、periods、people、goals、已确定的里程碑和所有 ID。根据交付物补充 tasks，用 taskIds 将任务关联到里程碑。不要新增人员。people 为空时，assigneeIds 填 []。若限制条件使计划无法执行，请先提问。使用 project.language 指定的语言。如有 subtasks，schemaVersion 用 "1.1"。只返回 Project Plan，去掉 constraints 和 sourceExcerpts。',
}
