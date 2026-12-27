import { ChevronDown } from 'lucide-react'

type Props = {
  label: string
  value: string
  choices: { id: string; label: string }[]
  choose: (id: string) => void
}

// Keep the native picker and its keyboard behavior. The visible label uses
// the board's type scale, while the native control stays at 16px on phones.
export default function OverviewSelect({ label, value, choices, choose }: Props) {
  const selected = choices.find((item) => item.id === value) ?? choices[0]
  return (
    <label className="pg-ov-select" title={selected.label}>
      <span aria-hidden="true">{selected.label}</span>
      <ChevronDown size={14} aria-hidden="true" />
      <select aria-label={label} value={selected.id} onChange={(e) => choose(e.target.value)}>
        {choices.map((choice) => (
          <option key={choice.id} value={choice.id}>
            {choice.label}
          </option>
        ))}
      </select>
    </label>
  )
}
