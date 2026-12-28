import type { Goal } from './find-actions.ts'

// A question can omit the product's vocabulary. Match combinations of clues
// locally, after exact labels. A task name, number or single incidental word
// should not by itself open an action. This matcher works entirely offline.
type Clues = readonly [Goal, RegExp, RegExp]

// Support both “8 of 20 pages” and “page 8/20”. The finder keeps the
// user's own label for display, including singular and plural forms.
const countedUnits = 'trang|tu|cau hoi|cau|bai tap|bai|anh|chu thich|chuong|posters?|pages?|words?|chapters?|photos?|captions?|(?:short )?videos?|questions?|exercises?|legendes?|legendas?|pies? de foto|fotos?|paginas?'
const progressRatio = '(\\d{1,5}) (?:tren|trong|of|out of|de|sur) (?:(?:tong )?so |the )?(\\d{1,5})'
const amountFirst = new RegExp('\\b' + progressRatio + ' (' + countedUnits + ')\\b')
const unitFirst = new RegExp('\\b(' + countedUnits + ') ' + progressRatio + '\\b')
const logging = /\b(da (?:doc|viet|ve|lam|soat)|doc den|xong|duoc|ghi|nhap|cap nhat|completed|read|written|wrote|finished|done|record|log|enter|put that|escrit[oa]s?|redigees?)\b/

export function unitKey(name: string) {
  return name.replace(/\b(posters?|pages?|words?|chapters?|photos?|captions?|videos?|questions?|exercises?|legendes?|legendas?|fotos?|paginas?)$/, (unit) =>
    unit.endsWith('s') ? unit.slice(0, -1) : unit,
  )
}

// The text helps locate the control. Never treat the reported number as
// a new value. Dates, bare fractions, and conflicting scales are ambiguous.
export function reportedCount(raw: string) {
  const after = amountFirst.exec(raw)
  const match = after ?? unitFirst.exec(raw)
  if (!match || (raw.match(/\d+/g)?.length ?? 0) !== 2) return
  const [value, total, unit] = after ? match.slice(1) : [match[2], match[3], match[1]]
  const steps = Number(total)
  if (Number(value) > steps || steps < 2 || steps > 10000) return
  return { whole: match[0] === raw, value: Number(value), steps, unit: unitKey(unit) }
}

const topics: Clues[] = [
  [
    'updates',
    /\b(mau|templates?)\b/,
    /\b(cap nhat|da dung|ban moi|phien ban|thay doi|co gi moi|newer|latest|new versions?|updates?|updated|changes|changed|upgrade)\b/,
  ],
  [
    'batch',
    /\b(quy trinh|workflows?|procedures?)\b/,
    /\b(gan|ap dung|hang loat|nhieu viec|apply|attach|in bulk|same workflow|several tasks|multiple tasks|across)\b/,
  ],
  [
    'reuse',
    /\b(quy trinh|workflows?|procedures?)\b/,
    /\b(luu|dung lai|tai su dung|save|reuse|turn into)\b/,
  ],
  [
    'compare',
    /\b(han nop|han giao|han chot|ngay nop|ngay giao|deadlines?|due dates?)\b/,
    /\b(so (sanh|hai|2)|doi chieu|khac nhau|khong khop|trong (file|tep|de|tai lieu)|pdf|compare|differ(ent)?|disagree|conflict(ing)?|syllabus|brief)\b/,
  ],
  [
    'people',
    /\b(phan cong|chia (lai )?((cong )?viec|deu)|giao (lai )?viec|phan viec|assign|reassign|redistribute|divide|split)\b/,
    /\b(cho|nhom|nguoi|thanh vien|cac ban|deu|lai|among|between|team|teammates?|classmates?|everyone|people|workload|work evenly)\b/,
  ],
  [
    'report',
    /\b(cho (thay|co)|thay (?:xem|giao)|co xem (?:bai|ket qua|tien do|bao cao|cong viec)|co xem duoc .{0,45}khong (?:can )?(?:dang nhap|vao nhom|tai khoan)|co giao|giao vien|giang vien|bao cao|teachers?|professors?|instructors?|reports?)\b/,
    /\b(gui|nop|cho xem|chia se|xem|an ten|dong gop|send|share|submit|show|read only|give|hide names?|who did what|redact|without (joining|an account|being a member)|(?:see|view|read) (?:(?:my|our|the) )?(?:team s )?(?:results?|progress|report|work|contributions?))\b/,
  ],
  [
    'history',
    /\b(lich su|nhat ky|history)\b/,
    /\b(xem|mo|dong gop|viec|du an|contributions?|activity|updates?|view|project)\b/,
  ],
  [
    'history',
    /\b(ai|moi nguoi|tung nguoi|tung ban|who|everyone|each person)\b/,
    /\b(da lam|(?:da|vua|moi) (cap nhat|sua)|dong gop|lam phan|lam (nhung )?gi|da (?:xong|hoan thanh)|(?:sua|chinh sua|cap nhat|thay doi) (?:gan nhat|lan cuoi)|(?:last|latest|recent) (?:changes?|edits?|updates?)|made (?:the )?changes|contribut(ed|ion|ions)?|has done|done|did what|changed|updated|finished|worked on)\b/,
  ],
  [
    'scope',
    /\b(ai(?! (da|vua|dang) )|mcp|chatgpt|agent|gemini)\b/,
    /\b(nho ai (sua|dieu chinh|lap|cho)|nhom viec|mot phan ke hoach|sua (.{1,32} )?viec|dieu chinh|lap lai ke hoach|selected tasks?|a few tasks?|revise|replan|adjust|edit|subset|selected part)\b/,
  ],
  [
    'calendar',
    /\b(lich(?! su)|ics|ical|calendars?|outlook)\b/,
    /\b(tai|luu|xuat|them vao|dua vao|dung tren|vao lich(?! su)|len lich(?! su)|lich (?:du an )?(?:tren|sang) (?:dien thoai|iphone)|export|download|save|add|import into|sync|google|apple|outlook|(?:dates?|deadlines?) (?:on|in|into|onto|to))\b/,
  ],
  [
    'layout',
    /\b(cot|giao dien|tinh nang|bang|columns?|layout|board|features?|important stuff|essentials)\b/,
    /\b(an|hien|tat|bat|thu gon|gon hon|toi gian|don gian|rut gon|tuy chinh|hide|turn off|show|reduce|simplify|customi[sz]e|fewer|declutter)\b/,
  ],
  [
    'urgent',
    /\b(gap(?! (?:doi|\d+ lan)\b)|khan cap|urgent|urgency)\b/,
    /\b(quan trong|uu tien|ma tran|important|importance|prioriti[sz]e|priority|matrix)\b/,
  ],
  [
    'repeat',
    /\b(lap lai|dinh ky|moi ngay|hang ngay|hang tuan|moi tuan|repeat(ing)?|recurr(ing|ence)|weekly|daily|every (day|week))\b/,
    /\b(viec|nhiem vu|dat|tao|cho lap|tu dong|nhac|tasks?|set up|make|create|automatically|to do)\b/,
  ],
  [
    'criteria',
    /\b(tieu chi|nghiem thu|dieu kien|tinh la|criteria|definition|counts as|requirements?)\b/,
    /\b(xong|hoan thanh|dat|viec|done|completed?|tasks?|acceptance)\b/,
  ],
  [
    'effort',
    /\b(uoc luong|uoc tinh|du kien|estimate|budget)\b/,
    /\b(thoi gian|gio|phut|thoi luong|time|duration|minutes?|hours?|effort)\b/,
  ],
  [
    'weights',
    /\b(chia|tinh|dat|chinh|doi|gan|khac nhau|chiem|assign|change|set|adjust|different|calculate|worth|weigh|contribute|give (?:.{1,32} )?(?:more|less) weight|count (?:double|twice as much|more|less)|trong so (?:lon|nho|cao|thap) hon)\b/,
    /\b(trong so|phan tram|chia diem|ti le|ty le|gap doi|weights?|percentages?|weighted progress|twice as much|count double|double (?:the )?(?:points?|credit)|(?:more|less) than (?:the )?(?:others|other (?:parts?|steps?)))\b/,
  ],
  [
    'review',
    /\b(them|can|tao|add|include|set up)\b/,
    /\b(buoc kiem tra|buoc duyet|khau duyet|duyet bai|phe duyet|review|approval)\b/,
  ],
  [
    'count',
    /\b(dem|theo doi|(?:nhap|ghi) (?:lai|vao dau|o dau|tien do|so)|cap nhat (?:tien do|so)|da (doc|viet|ve) bao nhieu|track|count|record|log|enter my progress)\b/,
    /\b(so luong|trang|chuong|cau|anh|poster|bai|phim|chu thich|tu vung|so tu|word count|pages?|words?|chapters?|questions?|photos?|captions?|videos?|posters?|exercises?|how many)\b/,
  ],
  // "Nhận thêm việc" asks about a teammate's capacity. Check this before
  // "thêm công việc" (create a task) and "thêm người" (invite a member).
  [
    'workload',
    /\b(ai|ban nao|nguoi nao|thanh vien|who|whose|anyone|anybody|someone (?:on|in) (?:the|my|our) team|which teammate)\b/,
    /\b(qua tai|ban nhat|ban qua|ranh|it viec|nhieu viec|con trong lich|con (?:thoi gian|suc)|qua nhieu|overloaded|too much|busy|busiest|available|free time|(?:free|time) to (?:help|take|work)|capacity|bandwidth|spare time)\b/,
  ],
  [
    'workload',
    /\b(ai|ban nao|nguoi nao|thanh vien)\b/,
    /\b(?:nhan|lam|ganh|om) (?:duoc )?(?:(?:them (?:duoc )?(?:(?:mot|vai|\d+) )?(?:viec|phan|nhiem vu|cong viec|task))|(?:viec|nhiem vu) tiep theo)\b/,
  ],
  [
    'workload',
    /\b(who|anyone|anybody|which teammate)\b/,
    /\b(?:take(?: on)?|pick up|handle|fit in|(?:time|room) for) (?:(?:an?|one|\d+) )?(?:more |another |extra |additional )?(?:tasks?|work|assignments?)\b/,
  ],
  [
    'add',
    /\b(them|tao|ghi nhanh|create|add)\b/,
    /\b(viec moi|mot viec|cong viec|new task|a task)\b/,
  ],
  ['breakdown', /\b(chia nho|tach|split|break down|divide)\b/, /\b(cong viec|nhiem vu|tasks?)\b/],
  [
    'breakdown',
    /\b(chia|tach|them|split|break|divide|add)\b/,
    /\b(viec con|tung phan|nhieu phan|chia thanh|buoc nho|checkbox|thanh truot|subtasks?|checklist|steps?|slider)\b/,
  ],
  [
    'proof',
    /\b(minh chung|bang chung|xac nhan|kiem chung|proof|evidence|verify|verification|confirm)\b/,
    /\b(thanh vien|ban khac|dong doi|gui|nop|them|viec|ket qua|da lam|dong gop|peer|work|members?|teammates?|contributions?|submit|attach|add)\b/,
  ],
  [
    'storage',
    /\b(mo|open)\b/,
    /\b(du an|bang nay|cong viec|project|board|this)\b.*\b(may|thiet bi|dien thoai|may tinh|trinh duyet|phone|devices?|computers?|laptops?|browser)\b/,
  ],
  [
    'storage',
    /\b(luu|chuyen|sao chep|doi may|dong bo|dung tren|sync|move|copy|save|switch)\b/,
    /\b(tai khoan|tren may|doi may|may khac|len may|dam may|dien thoai|thiet bi|trinh duyet|cloud|account|computers?|laptops?|phone|devices?|browser|offline)\b/,
  ],
  [
    'invite',
    /\b(moi|them (?:mot )?(?:ban|thanh vien|nguoi)|ru|tham gia|cung lam|lam (cung|chung)|vao nhom|vao du an|invite|join|share|collaborate|work together|get (?:my |our )?(?:team|classmates?|teammates?) (?:in|on|into))\b/,
    /\b(ban|nhom|nguoi khac|thanh vien|cung lop|qr|link|lien ket|(?:mot|may) (?:dua|nguoi) (?:vao|lam (?:cung|chung))|friends?|team(mates?)?|classmates?|members?|someone|others?)\b/,
  ],
  // Asking whether the current pace is enough is distinct from changing a date.
  [
    'pace',
    /\b(cu lam|the nay|toc do|tien do|co (?:bi )?tre|delay risk|at (?:this|our|the current) (?:rate|pace))\b/,
    /\b((?:tre|cham|muon) han (?:khong|ko|chu|khong nhi)|(?:giao|nop) (?:tre|cham|muon) (?:khong|ko|chu)|be late|miss (?:the |our )?deadline)\b/,
  ],
  [
    'shift',
    /\b(lui|hoan|doi (ngay|lich|han)|dich lich|tre|cham|muon han|nop muon|giao muon|late|slip(s|ped)?|move[sd]?|moving|postpone|delay(ed)?|push (?:back|(?:the )?(?:date|deadline) back)|reschedule)\b/,
    /\b(ngay|hom|tuan|lich|han|viec|anh huong|thi sao|day(s)?|weeks?|deadlines?|dates?|tasks?|what if|happens|affected)\b/,
  ],
  [
    'wait',
    /\b(ai|sao|vi sao|ly do|viec nao|viec gi|viec nay|dang|who|which|what|why|tasks?)\b/,
    /\b(cho (em|toi|minh|ai|ban|nhau)(?! xem)|(?:phai |dang )?cho (?:viec|phan|buoc) nao|(?:xong|hoan thanh) (?:cai |viec )?gi truoc|truoc khi (?:lam|bat dau)|doi (em|toi|minh|ai|ban|nhau)|bi (khoa|ket|chan)|dang cho|phu thuoc|(?:chua|khong) (?:the )?(?:tich|bat dau|lam duoc|mo khoa)|blocked|blocking|blocks|waiting|locked|stopping|holding .+ up|before (?:i|we|this|the task) can (?:start|begin|move on)|prerequisites?|unlock this task|can t (?:i |we )?(?:start|begin|check off))\b/,
  ],
  [
    'pace',
    /\b(kip|bao gio|khi nao|chung nao|du bao|on time|in time|by (the )?deadline|when|on track)\b/,
    /\b(nop|hoan thanh|xong|tien do|toc do|han|deadline|khong|ko|finish|ready|done|complete|deliver|make it|submit)\b/,
  ],
  [
    'pace',
    /\b(at (?:this|our|the current) (?:rate|pace)|on track|can (?:i|we)|will (?:i|we))\b/,
    /\b(?:make|meet|hit|finish by|be ready by|deliver by|submit by|on track for) (?:it )?(?:by )?(?:(?:our|the|this|next) )?(?:deadline|due date|monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|tonight|weekend|week|month)\b/,
  ],
  [
    'next',
    /\b(lam|bat dau|viec nao|viec gi|start|begin|do|work on|upcoming tasks|tackle|what (?:s|is|comes) next)\b/,
    /\b(gi truoc|truoc tien|tiep theo|lam gi (?:tiep|nua)|bat dau o dau|lam tiep (?:gi|viec nao|phan nao)|viec nao .{0,32}lam (?:duoc )?(?:luon|ngay)|toi viec gi|bay gio|hom nay|viec nao truoc|tu (?:viec nao|dau)|next|first|today|now|start with|begin with|right away|where (?:do|can|should) (?:i|we))\b/,
  ],
]

export function inferGoal(raw: string, labels: ReadonlyMap<string, Goal>): Goal | undefined {
  if (!raw || raw.length > 160 || raw.split(' ').length > 22) return
  // Keep a specific person's work and negated requests as literal searches.
  // In particular, “lùi hạn bài của Mai” may be a task title.
  if (
    /\b(cua (?!toi\b|minh\b|em\b|nhom\b|du an\b|cong viec\b)|khong muon|dung (?:gui|moi|them|chia se|xuat|chuyen)\b|do not|don t|never )/.test(
      raw,
    )
  )
    return
  if (/^ai (da |vua |dang )?(sua|doi|cap nhat|ghi|lam) (cong )?(viec|phan|muc|gi)\b/.test(raw))
    return 'history'
  const count = reportedCount(raw)
  if (count?.whole || (count && logging.test(raw))) return 'count'
  const cleaned = raw
    .replace(
      /^(?:(?:em|toi|minh|chung em|nhom em|nhom minh|to|ban) )?(?:(?:muon|can|co the|nen|phai|lam sao de|lam the nao de|giup em|chi em|cho em|xin|hay) )+/,
      '',
    )
    .replace(
      /^(?:please |how (do|can|should) (i|we) |i (need|want) to |can (i|we) |where can i |how to )+/,
      '',
    )
    .replace(/ (?:a|nhe|nhi|vay|voi|duoc khong|duoc ko|duoc k|duoc chu|please)$/, '')
  const phrase = labels.get(cleaned)
  if (phrase) return phrase
  for (const [goal, action, subject] of topics)
    if (action.test(raw) && subject.test(raw)) return goal
}
