# Customer WhatsApp delivery notifications

## 1. SQL to run

Run `supabase/migrations/20261218000005_whatsapp_delivery_notifications.sql` in Supabase Dashboard > SQL Editor. It adds:

- `orders`: `delivery_type`, `office_code`, `office_name`, `office_address`, `office_maps_url`, `driver_name`, `driver_phone`, `whatsapp_opt_in`
- table `customer_notifications`: `order_id`, `channel`, `template_key`, `status` (`pending`/`sent`/`failed`/`skipped`), `error`, `sent_at`, `message_text`, plus `provider`, `provider_message_id`, `dedupe_key`, `metadata`

## 2. Env vars (Vercel + local `.env.local`)

```
WHATSAPP_PROVIDER=manual            # manual or cloud_api
WHATSAPP_SENDER_NUMBER=213772627280 # ONLY for customer order messages
WHATSAPP_CLOUD_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_BUSINESS_ACCOUNT_ID=
WHATSAPP_APP_SECRET=
WHATSAPP_WEBHOOK_VERIFY_TOKEN=
```

Do not use `WHATSAPP_SENDER_NUMBER` for the public store contact. The store button stays `0554976515` (`NEXT_PUBLIC_WHATSAPP_NUMBER=213554976515`).

Meta webhook URL: `https://skinova-store.vercel.app/api/notifications/webhook`
Subscribe to `messages` status updates. Verify token = `WHATSAPP_WEBHOOK_VERIFY_TOKEN`.

## 3. Templates to submit in Meta Business Manager

Language: Arabic (`ar`). Category: Utility. Use these names and body texts exactly.

### skinova_office_pickup
Variables: `{{1}}` customer name, `{{2}}` order number, `{{3}}` store name, `{{4}}` office name, `{{5}}` office address, `{{6}}` maps link, `{{7}}` total, `{{8}}` tracking number.

```
مرحباً {{1}}،
طلبيتك رقم {{2}} من {{3}} وصلت إلى مكتب التوصيل:
{{4}}
{{5}}
الموقع: {{6}}
المبلغ المطلوب: {{7}}
رقم التتبع: {{8}}
```

### skinova_home_delivery
Variables: `{{1}}` customer name, `{{2}}` order number, `{{3}}` store name, `{{4}}` driver name, `{{5}}` driver phone, `{{6}}` total.

```
مرحباً {{1}}،
طلبيتك رقم {{2}} من {{3}} خرجت للتوصيل.
عامل التوصيل: {{4}}
رقم عامل التوصيل: {{5}}
المبلغ المطلوب: {{6}}
```

### Optional templates

**skinova_order_confirmed** — `{{1}}` customer name, `{{2}}` order number, `{{3}}` store name, `{{4}}` total.

```
مرحباً {{1}}،
تم تأكيد طلبيتك رقم {{2}} من {{3}}.
المبلغ المطلوب عند الاستلام: {{4}}
```

**skinova_order_shipped** — `{{1}}` customer name, `{{2}}` order number, `{{3}}` store name, `{{4}}` tracking number.

```
مرحباً {{1}}،
طلبيتك رقم {{2}} من {{3}} أصبحت قيد التوصيل.
رقم التتبع: {{4}}
```

**skinova_delivery_failed** — `{{1}}` customer name, `{{2}}` order number, `{{3}}` store name, `{{4}}` tracking number.

```
مرحباً {{1}}،
لم نتمكن من تسليم طلبيتك رقم {{2}} من {{3}}.
رقم التتبع: {{4}}
سنتواصل معك لتحديد موعد جديد.
```

**skinova_order_returned** — `{{1}}` customer name, `{{2}}` order number, `{{3}}` store name, `{{4}}` tracking number.

```
مرحباً {{1}}،
تمت إعادة طلبيتك رقم {{2}} من {{3}} إلى المتجر.
رقم التتبع: {{4}}
```

## 4. Usage

- Checkout: the WhatsApp opt-in checkbox is visible and checked by default. It is saved in `orders.whatsapp_opt_in`. Orders without consent are never sent.
- Manual mode (default): open Admin > **🔔 إشعارات واتساب** > **قائمة الرسائل للإرسال**, or open an order > **🔔 إشعارات العميل**. The button opens `wa.me` with the message prefilled, then marks it sent with a timestamp. It uses the WhatsApp account logged in on that device; to send from `0772627280`, that account must be logged in there.
- Cloud API mode: switch from Admin > **🔔 إشعارات واتساب** > **مزوّد الإرسال** to **WhatsApp Cloud API** after setting the env vars. Messages are sent using the approved templates.
- Templates, triggers (which status sends which template), provider, and test message are in Admin > **🔔 إشعارات واتساب**.
- Carrier status sync/webhook updates `delivery_type`, office and driver fields. The adapter reads `GET /api/v1/get/tracking/info` for history, `GET /api/v1/get/orders/status?trackings=<tracking>&status=all` for live status, office (`desk_address`, `desk_commune`, `desk_map_link`) and driver (`driver_phone`, latest activity `driver`), and `GET /api/v1/get/orders?tracking=<tracking>` for `stop_desk` (delivery type), `driver_name`, `status_reason` station/remark and fees (`tarif_prestation`, `tarif_retour`). If fields are missing, fill them manually in the order's **🔔 إشعارات العميل** block before sending.
