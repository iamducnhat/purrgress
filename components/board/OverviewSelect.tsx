import { ChevronDown } from 'lucide-react'

type Props = {
  trigger?: React.Ref<HTMLSelectElement>
  autoFocusTarget?: boolean
  label: string
  value: string
  choices: { id: string; label: string; group?: { id: string; label: string } }[]
  choose: (id: string) => void
}

// Keep the native picker and its keyboard behavior. The visible label uses
// the board's type scale, while the native control stays at 16px on phones.
export default function OverviewSelect({
  label,
  value,
  choices,
  choose,
  trigger,
  autoFocusTarget,
}: Props) {
  const selected = choices.find((item) => item.id === value) ?? choices[0]
  const sections: { group: Props['choices'][number]['group']; items: Props['choices'] }[] = []
  for (const choice of choices) {
    const previous = sections.at(-1)
    if (!previous || previous.group?.id !== choice.group?.id)
      sections.push({ group: choice.group, items: [choice] })
    else previous.items.push(choice)
  }
  const option = (choice: Props['choices'][number]) => (
    <option key={choice.id} value={choice.id}>
      {choice.label}
    </option>
  )
  return (
    <label className="pg-ov-select" title={selected.label}>
      <span aria-hidden="true">{selected.label}</span>
      <ChevronDown size={14} aria-hidden="true" />
      <select
        ref={trigger}
        data-start-focus={autoFocusTarget || undefined}
        aria-label={label}
        value={selected.id}
        onChange={(e) => choose(e.target.value)}
      >
        {sections.map(({ group, items }) =>
          group ? (
            <optgroup key={items[0].id} label={group.label}>
              {items.map(option)}
            </optgroup>
          ) : (
            items.map(option)
          ),
        )}
      </select>
    </label>
  )
}
