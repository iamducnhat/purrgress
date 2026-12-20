'use client'

import { useLanguage } from '@/components/Language'
import { useState } from 'react'

type Props = {
  label: string
  value: number | null
  limit: number
  onChange: (minutes: number | null) => void
}

function parts(value: number | null) {
  if (value === null) return { hours: '', minutes: '' }
  return {
    hours: value < 60 && value !== 0 ? '' : String(Math.floor(value / 60)),
    minutes: value % 60 ? String(value % 60) : '',
  }
}

// The contract stores whole minutes. Keep the fields independent while
// typing, so a cleared value stays distinct from explicitly offering zero.
export default function DurationField({ label, value, limit, onChange }: Props) {
  const tr = useLanguage()
  const [fields, setFields] = useState(() => parts(value))
  function change(hours: string, minutes: string) {
    if (!/^\d*$/.test(hours) || !/^\d*$/.test(minutes)) return
    setFields({ hours, minutes })
    onChange(!hours && !minutes ? null : Number(hours) * 60 + Number(minutes))
  }
  return (
    <fieldset className="field pt-duration">
      <legend>{label}</legend>
      <div>
        <label>
          <input
            type="number"
            aria-label={tr('{0} · Giờ', label)}
            inputMode="numeric"
            min={0}
            max={Math.floor(limit / 60)}
            value={fields.hours}
            placeholder="—"
            onChange={(e) => change(e.target.value, fields.minutes)}
          />
          <span>{tr('giờ')}</span>
        </label>
        <label>
          <input
            type="number"
            aria-label={tr('{0} · Phút', label)}
            inputMode="numeric"
            min={0}
            max={Math.max(0, limit - Number(fields.hours) * 60)}
            value={fields.minutes}
            placeholder="—"
            onChange={(e) => change(fields.hours, e.target.value)}
            onBlur={() => {
              if (Number(fields.minutes) >= 60) setFields(parts(value))
            }}
          />
          <span>{tr('phút')}</span>
        </label>
      </div>
    </fieldset>
  )
}
