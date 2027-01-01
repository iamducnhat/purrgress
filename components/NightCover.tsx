import { memo, useId, useMemo } from 'react'
import { hanoiPlates } from '../brand/purrgress/hanoi.mjs'

// The narrow reproductions keep the moon, the first span and the train.
// The inner drawing is generated entirely from the fixed plates and useId.
export default memo(function NightCover({ spread = false }: { spread?: boolean }) {
  const prefix = useId()
  const plates = useMemo(() => ({ __html: hanoiPlates(prefix) }), [prefix])
  return (
    <svg
      className="pt-night"
      xmlns="http://www.w3.org/2000/svg"
      xmlnsXlink="http://www.w3.org/1999/xlink"
      viewBox="0 0 1500 565"
      preserveAspectRatio={spread ? 'xMinYMid slice' : 'xMidYMid slice'}
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={plates}
    />
  )
})
