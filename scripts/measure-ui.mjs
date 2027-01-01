// Browser QA only. This file is outside both the app and the analytics pipeline.
// Run on a rendered page with the desired theme, locale and controls open.
// Do not send project text, input values, DOM nodes or screenshots anywhere.
// Count an entire visible text node even if its last line spills past the fold.
// A person still needs to check divider candidates, focus and content quality.

export function measureInterface() {
  const winW = window.innerWidth,
    winH = window.innerHeight,
    docTop = window.scrollY,
    info = [],
    edges = [],
    lines = []
  const doc = document.body
  const rect = (e) => e.getBoundingClientRect(),
    style = (e) => getComputedStyle(e)
  const show = (e) => rect(e).width > 0 && rect(e).height > 0 && style(e).visibility !== 'hidden'
  const root =
    [...doc.querySelectorAll('dialog[open],[role="dialog"],[aria-modal="true"]')]
      .filter(show)
      .at(-1) || doc
  const modal = root !== doc
  const bounds = rect(root)
  const sc = modal
    ? [root, ...root.querySelectorAll('*')]
        .filter(
          (e) =>
            show(e) &&
            !e.closest('details:not([open])') &&
            e.scrollHeight > e.clientHeight + 2 &&
            ['auto', 'scroll'].includes(style(e).overflowY) &&
            !/^(?:TEXTAREA|INPUT|SELECT)$/.test(e.tagName),
        )
        .sort((a, b) => b.scrollHeight - b.clientHeight - (a.scrollHeight - a.clientHeight))[0]
    : null
  const h = modal ? Math.min(winH, sc ? sc.clientHeight : rect(root).height) : winH,
    sy = sc ? sc.scrollTop : modal ? 0 : docTop
  const delta = sy - (sc ? rect(sc).top : modal ? rect(root).top : 0)
  const steps = modal
    ? sc
      ? sc.scrollHeight - h
      : 0
    : Math.max(0, document.documentElement.scrollHeight - h)
  const scrollBox = sc && rect(sc)
  const label = (e) => (e.getAttribute('class') || e.tagName || '').slice(0, 48)
  function collect(
    e,
    overlay = false,
    hidden = false,
    target = '',
    minY = -Infinity,
    maxY = Infinity,
  ) {
    const st = style(e),
      r = rect(e)
    if (
      /^(?:STYLE|SCRIPT|TEMPLATE|NOSCRIPT|OPTION|OPTGROUP|HEAD|META|LINK|path|rect|circle|title|desc|defs|polygon|polyline|line|mask|clipPath)$/.test(
        e.tagName,
      ) ||
      st.display === 'none' ||
      st.visibility === 'hidden' ||
      st.opacity === '0' ||
      st.clipPath === 'inset(50%)' ||
      (st.clip !== 'auto' && r.width <= 1 && r.height <= 1)
    )
      return
    const main = label(e)
    const exclude =
      e.hasAttribute('data-user-content') ||
      e.hasAttribute('data-reading') ||
      (hidden && !/^(?:A|BUTTON|SUMMARY|LABEL|INPUT|SELECT|TEXTAREA)$/.test(e.tagName))
    const fixed = modal
      ? !sc ||
        !sc.contains(e) ||
        ['fixed', 'sticky'].includes(st.position) ||
        e.parentElement?.closest('[data-sticky-label]')
      : overlay ||
        (['fixed', 'sticky'].includes(st.position) && !(st.top === 'auto' && st.bottom === 'auto'))
    const parent = (main && main.toLowerCase() !== e.tagName.toLowerCase() ? main : target) || main
    if (r.width > Math.min(145, winW * 0.5) && r.height > 0 && !e.closest('svg')) {
      // Closed outlines (inputs and cards) can sit near one another.
      // Two open rules with no content between them are one seam.
      const rule = !Number.parseFloat(st.borderLeftWidth) && !Number.parseFloat(st.borderRightWidth)
      const scrolling = !!sc && sc !== e && sc.contains(e) && !fixed
      const add = (pos, k) => {
        if (pos < minY || pos > maxY) return
        const clipped = scrolling && (pos < scrollBox.top || pos >= scrollBox.bottom)
        lines.push([
          r.x,
          r.right,
          Math.round((pos + delta) * 10) / 10,
          k,
          main || parent,
          rule,
          scrolling,
          clipped,
        ])
      }
      if (
        Number.parseFloat(st.borderTopWidth) > 0 &&
        st.borderTopStyle !== 'none' &&
        st.borderTopColor !== 'rgba(0, 0, 0, 0)'
      )
        add(r.top + 0.5, 't')
      if (
        Number.parseFloat(st.borderBottomWidth) > 0 &&
        st.borderBottomStyle !== 'none' &&
        st.borderBottomColor !== 'rgba(0, 0, 0, 0)'
      )
        add(r.bottom - 0.5, 'b')
      if (r.height <= 2.1 && st.backgroundColor !== 'rgba(0, 0, 0, 0)') add(r.top + 0.5, 'bg')
    }
    if (
      /(?:auto|hidden|scroll|clip)/.test(st.overflowY) &&
      r.height > 0 &&
      !modal &&
      e !== doc &&
      e.scrollHeight > r.height + 1
    ) {
      minY = Math.max(minY, r.top)
      maxY = Math.min(maxY, r.bottom)
    }
    const addText = (s, box) => {
      const raw =
        /^pre/.test(st.whiteSpace) || e.tagName === 'TEXTAREA' ? s : s.replace(/[\t\r\n ]+/g, ' ')
      if (
        !raw ||
        box.width < 0.2 ||
        box.height < 0.2 ||
        box.bottom <= minY ||
        box.top >= maxY ||
        box.right < 0 ||
        box.left > winW
      )
        return
      info.push({
        n: [...raw.normalize('NFC')].length,
        y: Math.round(box.top + delta),
        b: Math.ceil(box.bottom + delta),
        o: !!fixed,
        x: !!exclude,
      })
    }
    if (e.matches('span.pg-art:not(.pg-badge)')) addText('purrgress', r)
    if (e.tagName === 'SELECT') {
      let it =
        e.selectedOptions?.[0] || e.querySelector('option:checked') || e.querySelector('option')
      addText(it?.textContent || '', r)
      return
    }
    if (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA') {
      if (
        e.value &&
        ((!e.closest('[data-user-content]') &&
          e.matches('input[type="search"][data-example]:not([data-typed])')) ||
          e.matches(
            'input[data-ui-value], input[readonly][type=text]:not([data-user-content]):not([data-reading])',
          ))
      )
        addText(e.value, r)
      if (!e.value) addText(e.getAttribute('placeholder') || '', r)
      else if (e.type === 'button' || e.type === 'submit') addText(e.value || '', r)
      return
    }
    if (e.tagName === 'IMG' && e.hasAttribute('data-lettering'))
      addText(e.getAttribute('data-lettering') || '', r)
    for (const node of e.childNodes) {
      if (node.nodeType === 1) {
        if (e.tagName === 'DETAILS' && !e.hasAttribute('open') && node.tagName !== 'SUMMARY')
          continue
        collect(node, fixed, exclude, parent, minY, maxY)
      } else if (node.nodeType === 3 && node.nodeValue) {
        const range = document.createRange()
        range.selectNodeContents(node)
        const boxes = [...range.getClientRects()].filter((b) => b.width > 0 && b.height > 0)
        if (!boxes.length) continue
        if (modal && node.nodeValue.trim() && !e.closest('svg')) {
          for (const b of boxes) {
            const gap = Math.round(Math.min(b.left - bounds.left, bounds.right - b.right))
            if (gap < 10 && b.bottom > minY && b.top < maxY)
              edges.push([gap, e.tagName, Math.round(b.top + delta)])
          }
        }
        const top = boxes[0].top,
          bottom = boxes[boxes.length - 1].bottom
        addText(node.nodeValue, {
          width: boxes[0].width,
          height: bottom - top,
          top,
          bottom,
          left: boxes[0].left,
          right: boxes[0].right,
        })
      }
    }
  }
  collect(root)

  return visibleInterface({
    winW,
    winH,
    h,
    info,
    edges,
    lines,
    steps,
    sy,
    modal,
    overflow: document.documentElement.scrollWidth - winW,
  })
}

// With fixed text counted once, the peak changes only as a new line enters
// at the bottom. Sweep all entry points, not just the very top of the page.
export function visibleInterface({
  winW,
  winH,
  h,
  info,
  edges = [],
  lines,
  steps,
  sy,
  modal,
  overflow,
}) {
  const content = info.filter((i) => !i.x),
    points = new Set([0, Math.max(0, Math.min(steps, sy))])
  for (const j of content) if (!j.o) points.add(Math.max(0, Math.min(steps, j.y - h + 1)))
  const windowAt = (x) => content.filter((k) => k.o || (k.b > x && k.y < x + h)),
    length = (items) => items.reduce((s, i) => s + i.n, 0)
  let peak = 0,
    index = 0
  for (const y of points) {
    const c = length(windowAt(y))
    if (c > peak) {
      peak = c
      index = y
    }
  }
  const fences = []
  lines = [...lines].sort((a, b) => a[2] - b[2])
  for (let i = 0; i < lines.length; i++) {
    const a = lines[i]
    for (let j = i + 1; j < lines.length && lines[j][2] - a[2] <= 32; j++) {
      const b = lines[j],
        overlap = Math.min(a[1], b[1]) - Math.max(a[0], b[0])
      // A row below the scrollport cannot collide with its fixed footer.
      // Still compare it with its neighbors, including rows below the fold.
      if ((a[7] || b[7]) && a[6] !== b[6]) continue
      if (
        b[2] - a[2] > 5 &&
        !(
          a[5] &&
          b[5] &&
          a[3] === 'b' &&
          b[3] === 't' &&
          !info.some((s) => s.y < b[2] - 1 && s.b > a[2] + 1 && s.n)
        )
      )
        continue
      if (overlap >= Math.min(a[1] - a[0], b[1] - b[0]) * 0.65 && (a[2] !== b[2] || a[3] !== b[3]))
        fences.push([
          Math.round(a[2]),
          a[3] + ' ' + a[4],
          b[3] + ' ' + b[4],
          Math.round(10 * (b[2] - a[2])) / 10,
        ])
    }
  }
  const first = windowAt(sy)

  const limit = winW <= 655 || (winW <= 960 && winH <= 500) ? 200 : 350
  return {
    winW,
    winH,
    h,
    peak,
    first: length(first),
    at: index,
    limit,
    modal,
    overflow,
    fences,
    edges,
    withinLimit: peak <= limit,
  }
}

// Compare the controls that actually render next to each other. Keep this
// browser helper independent of the app and return only aggregate geometry.
export function measureControls() {
  const box = (e) => e.getBoundingClientRect()
  const visible = (e) =>
    e &&
    e.getClientRects().length &&
    box(e).width > 0 &&
    box(e).height > 0 &&
    getComputedStyle(e).visibility === 'visible' &&
    !e.closest('[hidden],[inert]')
  const root =
    [...document.querySelectorAll('dialog[open],[role="dialog"],[aria-modal="true"]')]
      .filter(visible)
      .at(-1) ?? document.body
  const rules = [
    ['action', ':scope > :is(.primary-action,.pt-quiet)'],
    ['guide', ':scope:is(.pg-priority-guide tr) > td > svg'],
    ['priority', ':scope:is(.pg-priority-head) > button'],
    ['header', ':scope > :is(button.pg-back,button.pt-ghost:has(.lucide-x))'],
    ['choice', ':scope > button:is([aria-pressed],[role=radio])'],
    ['project', ':scope:is(.pg-name) > :is(.pg-pen,.pg-settings-trigger)'],
    ['filter', ':scope:is(.hub-find) > :is(.hub-search,.hub-toggle)'],
    [
      'scope',
      ':scope:is(.pt-work):has(.pg-refine) :is(.pt-select-period,.pg-view-trigger,.pg-refine)',
    ],
    [
      'tools',
      ':scope:is(.pt-board-actions):has(.pt-search) :is(.pt-select-period,.pt-search,.pt-status-select,.pg-view-trigger,.pg-sort),' +
        ':scope:is(.pt-status-tabs[data-refine]) > :is(.pt-search,.pt-status-select,.pg-sort)',
    ],
    [
      'columns',
      ':scope:is(.pt-work):has(> .pt-periods):has(.pt-status-tabs[data-refine="true"]) ' +
        ':is(.pt-select-period,.pg-view-trigger,.pg-refine,.pt-search,.pt-status-select,.pg-sort)',
    ],
    ['timeline', ':scope:is(.gt-tools) :is(.gt-edit,.gt-go-today,.gt-scale)'],
    [
      'navigation',
      ':scope:is(.topbar-actions) > :is(.pg-language,.pg-display-button,.choose-theme,.export-action,.pg-open-projects,.pg-invite-button,.pc-mobile-toggle),' +
        ':scope:is(.topbar-actions) > .pg-session > :is(.pt-bell,.pg-signin)',
    ],
  ]
  // The period label and the two buttons share a grid row, but each side
  // of the row has its own parent in the DOM.
  const parents = new Set(
    root.querySelectorAll(
      '.pt-work:has(.pg-refine),.pt-board-actions:has(.pt-search),.pt-status-tabs[data-refine="true"],.gt-tools,.pg-priority-guide tr',
    ),
  )
  const indicators = []
  const headerInsets = []
  for (const element of root.querySelectorAll(
    'button,a[href],summary,label.pt-select-period,label.pt-status-select',
  )) {
    if (!visible(element)) continue
    parents.add(element.parentElement)
    // A button can be centered on its icon and still touch the dialog wall.
    // Compare the actual hit area against the panel, including nested sheets.
    if (
      element.matches('button.pg-back,button.pt-ghost:has(> .lucide-x)') &&
      element.closest(
        '.pt-sheet-head,.pt-modal-head,.pg-prefs>header,.pg-display-panel>header,.pg-create-dialog>div:first-child,.task-editor-head',
      )
    ) {
      const panel = element.closest('.board-dialog-panel')
      if (panel) {
        const surface = box(panel)
        const target = box(element)
        headerInsets.push(Math.min(target.left - surface.left, surface.right - target.right))
      }
    }
    const indicator = element.querySelector(
      ':scope > :is(.lucide-chevron-right,.lucide-chevron-down,.lucide-chevrons-up-down):is(:last-child,:has(+ select:last-child))',
    )
    if (!visible(indicator)) continue
    // Save has a hover surface even on narrow boards where the label is short.
    if (
      !element.matches('.pg-trial .pt-quiet') &&
      (box(element).width < 64 ||
        (getComputedStyle(element).borderRightStyle === 'none' &&
          getComputedStyle(element).backgroundColor === 'rgba(0, 0, 0, 0)'))
    )
      continue
    const gap =
      getComputedStyle(element).direction === 'rtl'
        ? box(indicator).left - box(element).left
        : box(element).right - box(indicator).right
    indicators.push(Math.round(gap * 10) / 10)
  }
  const groups = []
  for (const row of parents)
    for (const [kind, rule] of rules) {
      const items = [...row.querySelectorAll(rule)].filter(visible)
      if (!items.length || (items.length === 1 && kind !== 'priority')) continue
      groups.push({
        kind,
        items: items.map((item) => {
          const r = box(item),
            style = getComputedStyle(item)
          // A trailing disclosure is smaller than a leading action icon.
          const icon = item.querySelector(
            ':scope > svg.lucide:not(.lucide-chevron-down,.lucide-chevron-right)',
          )
          return {
            square:
              item.matches('.pt-bell,.pg-priority-head > button') ||
              (item.matches('.hub-toggle') && !item.textContent.trim()),
            top: r.top,
            bottom: r.bottom,
            left: r.left,
            right: r.right,
            radius: [
              style.borderStartStartRadius,
              style.borderStartEndRadius,
              style.borderEndEndRadius,
              style.borderEndStartRadius,
            ].join(' '),
            icon: visible(icon)
              ? [Math.round(box(icon).width), Math.round(box(icon).height)].join('x')
              : 0,
          }
        }),
      })
    }
  // A narrow, centered picker can split a word without overflowing its box.
  // Check word geometry without recording any text or rejecting CJK line breaks.
  const split = []
  const labels = [
    ...root.querySelectorAll('.pg-view-trigger > span, .pt-selected-period small'),
  ].filter(visible)
  for (const [index, label] of labels.entries()) {
    const range = document.createRange()
    for (const node of label.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE) continue
      for (const word of node.textContent.matchAll(/[\p{Script=Latin}\p{M}]+/gu)) {
        range.setStart(node, word.index)
        range.setEnd(node, word.index + word[0].length)
        const rects = [...range.getClientRects()]
        if (rects.some((rect) => rect.top >= rects[0].bottom - 1)) split.push(index)
      }
    }
  }
  return controlDifferences(groups, indicators, headerInsets, [...new Set(split)])
}

// Wrapped labels can legitimately make the next row taller. Compare height
// and alignment only within a row. The buttons can have different widths.
export function controlDifferences(groups, indicators = [], headerInsets = [], split = []) {
  const issues = split.map((index) => ({ kind: 'view', index, diff: ['word'] }))
  for (const [index, gap] of headerInsets.entries()) {
    if (gap < 7.5) issues.push({ kind: 'header', index, diff: ['inset'], gap })
  }
  for (const { kind, items } of groups) {
    if (kind === 'columns') {
      // Each row already has its own spacing checks. Compare the two
      // outlines as well, except when a view has no sort column.
      if (items.length === 6) {
        const ordered = [...items].sort((a, b) => a.top - b.top || a.left - b.left)
        const upper = ordered.slice(0, 3).sort((a, b) => a.left - b.left)
        const lower = ordered.slice(3).sort((a, b) => a.left - b.left)
        for (const [index, cell] of lower.entries()) {
          const peer = upper[index]
          const diff = ['left', 'right'].filter((edge) => Math.abs(cell[edge] - peer[edge]) > 1)
          if (diff.length) issues.push({ kind, index, diff })
        }
      }
      continue
    }
    for (const [index, item] of items.entries()) {
      if (item.square && Math.abs(item.right - item.left - (item.bottom - item.top)) > 1) {
        issues.push({ kind, index, diff: ['aspect'] })
      }
    }
    let rowGap
    for (let index = 1; index < items.length; index++) {
      const a = items[index - 1],
        b = items[index]
      const sharedLine = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
      const diff = []
      if (kind === 'guide' && Math.abs(a.top - b.top) > 1) diff.push('top')
      if (!sharedLine) rowGap = undefined
      if (a.radius !== b.radius) diff.push('radius')
      if (a.icon && b.icon && a.icon !== b.icon) diff.push('icon')
      if (sharedLine) {
        if (Math.abs(a.bottom - a.top - (b.bottom - b.top)) > 1) diff.push('height')
        if (Math.abs(a.top + a.bottom - b.top - b.bottom) > 2) diff.push('center')
        const gap = Math.max(a.left, b.left) - Math.min(a.right, b.right)
        if (gap < -1) diff.push('overlap')
        else if (kind === 'scope') {
          rowGap ??= gap
          if (gap < 5.5 || Math.abs(gap - rowGap) > 0.5) diff.push('gap')
        }
        // Adjacent form actions use an 8 px gap. Segmented switches and
        // title bars follow separate spacing rules. Allow fractional pixels.
        else if (['action', 'filter', 'tools', 'timeline'].includes(kind) && gap < 7.5)
          diff.push('gap')
      }
      if (diff.length) issues.push({ kind, index, diff })
    }
  }
  return {
    groups: groups.length,
    indicators: indicators.length,
    closeToEdge: indicators.filter((gap) => gap < 8),
    issues,
  }
}
