/* Placeholder adapter returned when SHIPPING_CARRIER names a carrier whose
   adapter file has not been added yet. The real endpoints must come from the
   carrier's API documentation. */

function notReady(name) {
  const err = new Error(`Carrier adapter "${name}" is not implemented yet. Add lib/shipping/carriers/${name}.js from the carrier API docs.`)
  err.code = 'CARRIER_ADAPTER_NOT_READY'
  return err
}

export default function pendingAdapter(name) {
  return {
    name,
    isManual: false,
    configured: false,
    async createShipment() { throw notReady(name) },
    async getStatus() { throw notReady(name) },
    async cancelShipment() { throw notReady(name) },
    async getLabel() { throw notReady(name) },
  }
}
