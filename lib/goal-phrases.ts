import type { Goal } from './find-actions.ts'

// A question can omit the product's vocabulary. Match combinations of clues
// locally, after exact labels. A task name, number or single incidental word
// should not by itself open an action. No board data or queries leave the tab.
type Clues = readonly [Goal, RegExp, RegExp]
const topics: Clues[] = [
  [
    'updates',
    /\b(mau|templates?)\b/,
    /\b(cap nhat|da dung|ban moi|phien ban|thay doi|newer|latest|new version|updated?|updates|changes|upgrade)\b/,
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
    /\b(cho (thay|co)|thay giao|co giao|giao vien|giang vien|bao cao|teachers?|professors?|instructors?|reports?)\b/,
    /\b(gui|nop|cho xem|chia se|xem|an ten|dong gop|send|share|submit|show|read only|give|hide names?|who did what|redact)\b/,
  ],
  [
    'history',
    /\b(lich su|nhat ky|history)\b/,
    /\b(xem|mo|dong gop|viec|du an|contributions?|activity|updates?|view|project)\b/,
  ],
  [
    'history',
    /\b(ai|moi nguoi|tung nguoi|tung ban|who|everyone|each person)\b/,
    /\b(da lam|da (cap nhat|sua)|dong gop|lam phan|lam (nhung )?gi|da xong|contribut(ed|ion|ions)?|has done|done|did what|changed|updated|finished|worked on)\b/,
  ],
  [
    'scope',
    /\b(ai(?! (da|vua|dang) )|mcp|chatgpt|agent|gemini)\b/,
    /\b(nho ai (sua|dieu chinh|lap|cho)|nhom viec|mot phan ke hoach|sua (.{1,32} )?viec|dieu chinh|lap lai ke hoach|selected tasks?|a few tasks?|revise|replan|adjust|edit|subset|selected part)\b/,
  ],
  [
    'calendar',
    /\b(lich(?! su)|ics|ical|calendar|outlook)\b/,
    /\b(tai|luu|xuat|them vao|dua vao|dung tren|export|download|save|add|import into|google|apple|outlook)\b/,
  ],
  [
    'layout',
    /\b(cot|giao dien|tinh nang|bang|columns?|layout|board|features?|important stuff|essentials)\b/,
    /\b(an|hien|tat|bat|thu gon|gon hon|toi gian|don gian|rut gon|tuy chinh|hide|turn off|show|reduce|simplify|customi[sz]e|fewer|declutter)\b/,
  ],
  [
    'urgent',
    /\b(gap|khan cap|urgent|urgency)\b/,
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
    /\b(chia|tinh|dat|chinh|doi|gan|khac nhau|assign|change|set|adjust|different|calculate)\b/,
    /\b(trong so|phan tram|chia diem|ti le|ty le|weights?|percentages?|weighted progress)\b/,
  ],
  [
    'review',
    /\b(them|can|tao|add|include|set up)\b/,
    /\b(buoc kiem tra|buoc duyet|khau duyet|duyet bai|phe duyet|review|approval)\b/,
  ],
  [
    'count',
    /\b(dem|theo doi|ghi lai|da (doc|viet|ve) bao nhieu|track|count|record|log)\b/,
    /\b(so luong|trang|chuong|cau|anh|poster|bai|phim|tu vung|pages?|words?|chapters?|questions?|photos?|posters?|exercises?|how many)\b/,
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
    /\b(moi|them|cung lam|lam (cung|chung)|vao nhom|vao du an|invite|join|share|collaborate|work together)\b/,
    /\b(ban|nhom|nguoi khac|thanh vien|cung lop|qr|link|lien ket|friends?|team(mates?)?|classmates?|members?|someone|others?)\b/,
  ],
  [
    'workload',
    /\b(ai|ban nao|nguoi nao|thanh vien|who|whose|anyone)\b/,
    /\b(qua tai|ban nhat|ban qua|ranh|it viec|nhieu viec|con thoi gian|qua nhieu|overloaded|too much|busy|busiest|available|free time|capacity|bandwidth|spare time)\b/,
  ],
  [
    'wait',
    /\b(ai|sao|vi sao|ly do|viec nao|viec gi|dang|who|which|what|why|tasks?)\b/,
    /\b(cho (em|toi|minh|ai|ban|nhau)|doi (em|toi|minh|ai|ban|nhau)|bi (khoa|ket|chan)|dang cho|phu thuoc|khong (the )?(tich|bat dau)|blocked|blocking|blocks|waiting|locked|stopping|holding .+ up)\b/,
  ],
  [
    'pace',
    /\b(kip|bao gio|khi nao|du bao|on time|by (the )?deadline|when|on track)\b/,
    /\b(nop|hoan thanh|xong|tien do|han|deadline|khong|ko|finish|ready|done|complete|deliver|make it|submit)\b/,
  ],
  [
    'shift',
    /\b(lui|doi (ngay|lich|han)|dich lich|tre|cham|muon han|late|slip(s|ped)?|move|postpone|delay(ed)?|push back|reschedule)\b/,
    /\b(ngay|tuan|lich|han|viec|anh huong|thi sao|day(s)?|weeks?|deadlines?|dates?|tasks?|what if|happens|affected)\b/,
  ],
  [
    'next',
    /\b(lam|bat dau|viec nao|start|begin|do|work on|upcoming tasks|can i tackle)\b/,
    /\b(gi truoc|truoc tien|tiep theo|bay gio|hom nay|viec nao truoc|tu dau|next|first|today|now|start with|begin with)\b/,
  ],
]

export function inferGoal(raw: string, labels: ReadonlyMap<string, Goal>): Goal | undefined {
  if (!raw || raw.length > 160 || raw.split(' ').length > 22) return
  // Keep a specific person's work and negated requests as literal searches.
  // In particular, “lùi hạn bài của Mai” may be a task title.
  if (
    /\b(cua (?!toi\b|minh\b|em\b|nhom\b|du an\b|cong viec\b)|khong muon|dung gui|do not|don t|never )/.test(
      raw,
    )
  )
    return
  if (/^ai (da |vua |dang )?(sua|doi|cap nhat|ghi|lam) (cong )?(viec|phan|muc|gi)\b/.test(raw))
    return 'history'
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
