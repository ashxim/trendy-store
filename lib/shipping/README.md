# Shipping adapters

Common interface in `lib/shipping/index.js`:

| Method | Purpose |
| --- | --- |
| `createShipment(order)` | Create the parcel at the carrier. Return tracking number, carrier reference/id, carrier status, tracking URL, label URL. |
| `getStatus(order)` | Read the current carrier status + fees for one order. |
| `cancelShipment(order)` | Cancel a parcel (if the carrier supports it). |
| `getLabel(order)` | Return a label URL or PDF/base64 (if the carrier supports it). |
| `getShipmentDetails(trackingNumber)` (optional) | Return normalized customer delivery fields: `deliveryType`, `officeName`, `officeAddress`, `officeMapsUrl`, `officeLatitude`, `officeLongitude`, `driverName`, `driverPhone`, `carrierStatus`, `lastUpdate`. Missing fields must stay empty. |
| `resolveOffice(order)` (optional) | Resolve the selected stop-desk office code/name to `officeName`, `officeAddress`, `officeMapsUrl`. Cache the carrier desk list. |

## Current modes

- `ecotrack` (Delivery Express): used automatically when `DELIVERY_API_URL` and
  `DELIVERY_API_TOKEN` are set. `createShipment` calls `POST /api/v1/create/order`
  and saves the tracking number. `getStatus` reads `GET /api/v1/get/tracking/info`
  plus `GET /api/v1/get/orders/status?trackings=<tracking>&status=all` for status,
  desk and driver fields.
  `getLabel` downloads the PDF from `GET /api/v1/get/order/label`. To force manual
  mode set `SHIPPING_CARRIER=manual`.
- `manual`: no API call. Orders go to `ready_to_ship` locally so the dashboard
  flow works. Status sync is a no-op.
- `SHIPPING_CARRIER=<name>` without an adapter file: returns
  `CARRIER_ADAPTER_NOT_READY`.

## Adding another carrier

1. Put credentials in environment variables only. Never put secrets in code.
2. Create `lib/shipping/carriers/<name>.js` with the four methods above.
3. Register it in `ADAPTERS` in `lib/shipping/index.js`.
4. Set `SHIPPING_CARRIER=<name>`.
5. If the carrier sends webhooks: set `CARRIER_WEBHOOK_SECRET`, give the URL
   `https://<site>/api/shipping/webhook` to the carrier.
6. The Vercel Cron job (`/api/shipping/sync`, daily on Hobby) refreshes in-transit
   orders. Manual refresh works from the orders dashboard.

## Status mapping

Raw carrier statuses are mapped to store statuses in `lib/shipping/statusMap.js`.
Edit the keyword lists there if the carrier uses other words.

## Validation before sending

`lib/shipping/validate.js` checks: customer name, Algerian phone number,
wilaya id (1–58), wilaya name, commune, home address or stopdesk, COD amount
(total_price > 0), product description and parcel weight
(`DEFAULT_PARCEL_WEIGHT_KG`, default 0.5 kg).
