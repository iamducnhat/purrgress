import ts from 'typescript'

// A transparent select sits above a separate trigger in just these controls.
// Other single-selects get one arrow from app/pickers.css, including on hover.
const triggers = /\b(pg-language|pg-sort|pg-ov-select|pt-select-period|pt-status-select)\b/
const tag = (node) =>
  ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : null
const attr = (open, key) =>
  open?.attributes.properties
    .find((a) => ts.isJsxAttribute(a) && a.name.getText() === key)
    ?.initializer?.getText()
const arrow = (node) =>
  /^(ChevronDown|ChevronsUpDown|ChevronDownIcon|CaretDown|CaretDownIcon|ChevronsUpDownIcon)$/.test(
    tag(node)?.tagName.getText(),
  )

export function reviewPicker(open) {
  const id = attr(open, 'id')
  const self = ts.isJsxSelfClosingElement(open) ? open : open.parent
  const parent = tag(self.parent)
  const label = { namedById: false, extraArrow: false }
  if (parent && !triggers.test(attr(parent, 'className') || '')) {
    label.extraArrow = self.parent.children.some(arrow)
  }
  if (id)
    for (let p = self.parent; p && !ts.isFunctionLike(p); p = p.parent) {
      if (!ts.isJsxElement(p)) continue
      if (
        p.children.some(
          (child) =>
            tag(child)?.tagName.getText() === 'label' && attr(tag(child), 'htmlFor') === id,
        )
      ) {
        label.namedById = true
        break
      }
    }
  return label
}
