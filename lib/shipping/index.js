import manualAdapter from './manualAdapter'
import pendingAdapter from './pendingAdapter'
import ecotrackAdapter, { isEcotrackConfigured } from './carriers/ecotrack'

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
  ecotrack: ecotrackAdapter,
  delivery_express: ecotrackAdapter,
  deliveryexpress: ecotrackAdapter,
}

export function getShippingAdapter() {
  const configured = String(process.env.SHIPPING_CARRIER || '').trim().toLowerCase()
  /* Default to Delivery Express when its API credentials exist; otherwise manual. */
  const name = configured || (isEcotrackConfigured() ? 'ecotrack' : 'manual')
  if (ADAPTERS[name]) return ADAPTERS[name]
  return pendingAdapter(name)
}

export function carrierName() {
  return getShippingAdapter().name
}
