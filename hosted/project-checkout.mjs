const uuid = (x) => typeof x === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x)
const projectPrice = 100

// Polar can include tax in the listed dollar or add it at checkout. In the
// first case a $1 order can have a net of 91 cents and 9 cents of tax.
function matchesProjectPrice(order) {
  const { net_amount: net, tax_amount: tax, total_amount: total } = order
  return (
    order.currency === 'usd' &&
    order.subtotal_amount === projectPrice &&
    order.discount_amount === 0 &&
    Number.isSafeInteger(net) &&
    net > 0 &&
    Number.isSafeInteger(tax) &&
    tax >= 0 &&
    Number.isSafeInteger(total) &&
    total === net + tax &&
    (net === projectPrice || total === projectPrice)
  )
}

// Webhooks and a returning owner use the same validation. The order and its
// customer come from Polar. Never derive a grant from a redirect or the browser.
export function readOrder(order, expected, options) {
  const { org, product, prefix } = options
  const customer = order?.customer?.external_id
  const workspace =
    typeof customer === 'string' && customer.startsWith(prefix) ? customer.slice(prefix.length) : ''
  const lease = order?.metadata?.report_lease
  if (
    !uuid(order?.id) ||
    order.id !== expected ||
    order.product_id !== product ||
    order.product?.id !== product ||
    order.product?.organization_id !== org ||
    order.customer?.organization_id !== org ||
    !uuid(workspace) ||
    !uuid(lease) ||
    !uuid(order.checkout_id) ||
    order.subscription_id != null ||
    order.product?.is_recurring !== false ||
    !matchesProjectPrice(order)
  )
    return null
  const modified = order.modified_at || order.created_at
  if (!Number.isFinite(Date.parse(modified))) throw 502
  const paid = order.status === 'paid' && order.paid === true && order.refunded_amount === 0
  const refunded =
    ['refunded', 'partially_refunded', 'void'].includes(order.status) || order.refunded_amount > 0
  return {
    record: { workspace, checkout: order.checkout_id, lease, order: order.id, paid, modified },
    settled: paid || refunded,
  }
}

// If a merchant changed scopes, fail before sending someone to checkout.
// Use the same constrained read needed to recover a delayed delivery.
async function findOrders(polar, options, customer, checkout) {
  const query = new URLSearchParams({
    organization_id: options.org,
    product_id: options.product,
    external_customer_id: customer,
    limit: checkout ? '2' : '1',
  })
  if (checkout) query.set('checkout_id', checkout)
  const result = await polar('orders/?' + query)
  if (!Array.isArray(result?.items)) throw 502
  return result.items
}

export async function projectCheckout({
  actor,
  id,
  email,
  checking,
  options,
  origin,
  polar,
  purchase,
  response,
  open,
}) {
  const key = { actor, id }
  const status = (state) => response(200, { state })
  const pending = () => (checking ? status('pending') : response(409, { pending: true }))
  const paid = () => (checking ? status('paid') : response(409, { purchased: true }))
  let info = await purchase('inspect', key)
  if (!info.enabled) return response(403)
  if (info.purchased) return paid()
  if (!uuid(info.workspace)) throw 502
  if (!info.busy && checking) return status('closed')
  if (info.busy && !uuid(info.checkout)) return pending()
  const external_customer_id = options.prefix + info.workspace
  const before = info.workspace
  if (!checking) {
    try {
      await findOrders(polar, options, external_customer_id)
    } catch {
      return response(503, { error: 'order_unavailable' })
    }
    info = await purchase('lease', key)
    if (!info.enabled) return response(403)
    if (info.purchased) return paid()
    if (info.workspace !== before) throw 502
    if (info.busy && !uuid(info.checkout)) return pending()
  }
  if (!uuid(info.lease)) throw 502
  const return_url = origin + '/?reportPayment=return'
  const checkout = info.busy
    ? await polar('checkouts/' + info.checkout)
    : await polar('checkouts/', {
        products: [options.product],
        external_customer_id,
        customer_email: email,
        metadata: { report_lease: info.lease },
        allow_discount_codes: false,
        allow_trial: false,
        success_url: return_url,
        return_url,
      })
  if (
    !uuid(checkout.id) ||
    (info.busy && checkout.id !== info.checkout) ||
    checkout.external_customer_id !== external_customer_id ||
    checkout.metadata?.report_lease !== info.lease ||
    checkout.product_id !== options.product ||
    checkout.currency !== 'usd' ||
    checkout.amount !== projectPrice ||
    !Number.isFinite(Date.parse(checkout.expires_at))
  )
    throw 502

  if (info.busy && checkout.status !== 'open') {
    const orders = await findOrders(polar, options, external_customer_id, info.checkout)
    if (orders.length > 1) throw 502
    if (orders.length === 1) {
      const orderId = orders[0].id
      if (!uuid(orderId)) throw 502
      const current = await polar('orders/' + orderId)
      const buy = readOrder(current, orderId, options)
      if (
        !buy ||
        buy.record.checkout !== info.checkout ||
        buy.record.lease !== info.lease ||
        buy.record.workspace !== info.workspace
      )
        throw 502
      if (!buy.settled) return pending()
      const { record } = buy
      const event =
        'verified:' +
        record.order +
        ':' +
        Date.parse(record.modified) +
        ':' +
        (record.paid ? 'paid' : 'refunded')
      await purchase('apply', { ...record, event })
      const fresh = await purchase('inspect', key)
      if (!fresh.enabled) return response(403)
      if (fresh.purchased) return paid()
      return !fresh.busy && checking ? status('closed') : pending()
    }
    if (['expired', 'failed'].includes(checkout.status)) {
      await purchase('release', { ...key, checkout: info.checkout })
      return checking ? status('closed') : response(409, { pending: true })
    }
    return pending()
  }
  if (checkout.status !== 'open') return pending()
  if (checking) return status('open')
  if (!info.busy) {
    const saved = await purchase('created', {
      ...key,
      lease: info.lease,
      checkout: checkout.id,
      expires: checkout.expires_at,
    })
    if (!saved.ok) throw 502
  }
  return open(checkout.url)
}
