import manualAdapter from './manualAdapter'
import pendingAdapter from './pendingAdapter'

/* Carrier adapter registry.
   To add a carrier: create lib/shipping/carriers/<name>.js that exports the
   same shape as manualAdapter (createShipment, getStatus, cancelShipment,
   getLabel), add it here, then set SHIPPING_CARRIER=<name>.

   Adapter methods get the full order row and return:
     createShipment -> { ok, trackingNumber, carrierReference, carrierId,
                         carrierStatus, status, trackingUrl, labelUrl, message }
     getStatus      -> { ok, carrierStatus, status, trackingUrl, labelUrl,
                         deliveryFee, returnFee, deliveredAt }
     cancelShipment -> { ok, message }
     getLabel       -> { ok, url, message }
   On failure throw an Error with a readable .message (and optional .code). */

const ADAPTERS = {
  manual: manualAdapter,
}

export function getShippingAdapter() {
  const name = String(process.env.SHIPPING_CARRIER || 'manual').trim().toLowerCase()
  if (ADAPTERS[name]) return ADAPTERS[name]
  return pendingAdapter(name)
}

export function carrierName() {
  return getShippingAdapter().name
}
