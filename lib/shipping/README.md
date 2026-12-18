# Shipping adapters

Common interface in `lib/shipping/index.js`:

| Method | Purpose |
| --- | --- |
| `createShipment(order)` | Create the parcel at the carrier. Return tracking number, carrier reference/id, carrier status, tracking URL, label URL. |
| `getStatus(order)` | Read the current carrier status + fees for one order. |
| `cancelShipment(order)` | Cancel a parcel (if the carrier supports it). |
| `getLabel(order)` | Return a label URL or PDF/base64 (if the carrier supports it). |

## Current modes

- `SHIPPING_CARRIER=manual` (default): no API call. Orders go to `ready_to_ship`
  locally so the dashboard flow works. Status sync is a no-op.
- `SHIPPING_CARRIER=<name>` without an adapter file: returns
  `CARRIER_ADAPTER_NOT_READY`. This is intentional: endpoints are never guessed.

## Adding the real carrier

1. Wait for the carrier API documentation and credentials.
2. Put credentials in environment variables only (for example `CARRIER_API_URL`,
   `CARRIER_API_KEY`, `CARRIER_API_SECRET`). Never put secrets in code.
3. Create `lib/shipping/carriers/<name>.js` with the four methods above.
4. Register it in `ADAPTERS` in `lib/shipping/index.js`.
5. Set `SHIPPING_CARRIER=<name>`.
6. If the carrier sends webhooks: set `CARRIER_WEBHOOK_SECRET`, give the URL
   `https://<site>/api/shipping/webhook` to the carrier.
7. Otherwise the Vercel Cron job (`/api/shipping/sync`) refreshes in-transit
   orders every 4 hours. Manual refresh works from the orders dashboard.

## Status mapping

Raw carrier statuses are mapped to store statuses in `lib/shipping/statusMap.js`.
Edit the keyword lists there if the carrier uses other words.

## Validation before sending

`lib/shipping/validate.js` checks: customer name, Algerian phone number,
wilaya id (1–58), wilaya name, commune, home address or stopdesk, COD amount
(total_price > 0), product description and parcel weight
(`DEFAULT_PARCEL_WEIGHT_KG`, default 0.5 kg).
