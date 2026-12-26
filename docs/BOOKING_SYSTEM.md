# Booking system: current state and target design

Status: proposal for v2. Nothing in this document is implemented yet.

## 1. What exists today

Flow when a visitor clicks "Zaplanuj Lekcje":

1. `CtaButton` opens `CalendarModal` → `CustomCalendar`.
2. The client picks a duration (60 / 90 / 120 min) and a day in `react-day-picker`
   (tomorrow … +30 days, Saturdays disabled).
3. On every day click the browser calls `GET /api/freebusy?date=YYYY-MM-DD`.
4. The Express server (not in this repo, see below) calls Google Calendar
   `freebusy.query` for that single day with a **service account** and returns
   the busy intervals.
5. The browser converts busy intervals to `"HH:MM"` strings, combines them with
   a hard-coded `WORKING_HOURS` table and `generateAvailabilitySlots()` to draw a
   30-minute grid (`DailyAvailabilityBar`).
6. The client can collect several slots, then fills `CalendarForm`.
7. `CalendarForm` writes **directly from the browser** to Firestore collection
   `meetings` with the Firebase client SDK. Nothing is written to Google
   Calendar.

### Problems found

| # | Problem | Why it matters |
|---|---------|----------------|
| 1 | `src/server.ts` and `src/routes/**` are referenced by `package.json` and `tsconfig.server.json` but are **not committed**. | The backend only exists on one machine. It must be committed before any backend work can be shared. |
| 2 | A booking never creates a Calendar event. | The slot still shows as free to the next visitor → double bookings until the tutor adds the event by hand. |
| 3 | Availability rules (working hours, step, durations, 30-day horizon) live in the browser. | Anyone can send any slot to Firestore. The server cannot validate because it does not know the rules. |
| 4 | Firestore is written from the browser with no server in between. | Spam / garbage data; the rules must be open for writes, so anyone can create "meetings". |
| 5 | Time zone handling is mixed. `calendarClient.ts` hard-codes `+01:00`, which is wrong from late March to late October (CEST is `+02:00`). `WORKING_HOURS` are resolved in Europe/Warsaw but slot strings are built in the visitor's local zone. `new Date(s.dateISO)` parses as UTC. | Off-by-one-hour availability in summer; wrong grid for a visitor abroad. |
| 6 | Busy intervals are compared as `"HH:MM"` strings. An event ending at midnight becomes `"00:00"` and the comparison breaks. Multi-day events are not handled. | Occasional phantom free slots. |
| 7 | One `freebusy` request per clicked day. | Slow UI (spinner on every click), more Google API calls than needed, and days with zero availability are not visually marked. |
| 8 | `@tanstack/react-query` is installed but unused; `console.log` leaks config and credential lengths; the `Calendar` component with the Google appointment-schedule iframe is dead code. | Housekeeping, not blocking. |

## 2. Options considered

| Option | Pros | Cons |
|--------|------|------|
| **A. Google Appointment Schedules embed** (what `Calendar.tsx` tried) | Zero backend, Google handles everything. | No custom form (school, class, online/onsite), no branding, no multi-slot booking, iframe UX on mobile. |
| **B. Calendly / Cal.com** | Mature, reliable. | Monthly cost or self-hosting, same branding/form limits, the custom UI already built would be thrown away. |
| **C. Own backend + Google Calendar as source of truth** (recommended) | Keeps the existing UI and form, full control of rules, no vendor cost, Calendar stays the tutor's single place to manage time. | We own correctness: time zones, races, validation. This document defines how. |

## 3. Target design (option C)

### 3.1 Principle: Google Calendar is the single source of truth for *time*

- Availability = working hours **minus** busy intervals from `freebusy`.
- A booking request **creates a tentative Calendar event immediately**
  (title prefix `[WSTĘPNA]`), so the slot disappears from `freebusy` for the
  next visitor while Wojtek decides. No separate "slots" table has to be kept in
  sync.
- Approving renames the event to the final title; rejecting deletes it, which
  frees the slot automatically. Adding a private event in Calendar blocks a slot.
- Firestore stores the **business record** (who booked, contact data, school,
  online/onsite, status) and the Calendar `eventId` for each slot.

### 3.2 Components

```
Browser (React)            Backend (Express, one codebase)          Google / Firebase
───────────────            ────────────────────────────────          ─────────────────
CustomCalendar  ──GET /api/availability?from&to&duration──▶ freebusy.query (one call per window)
   ▲                                   │
   └── list of bookable start times ◀──┘  (server applies working hours, buffer, lead time)

CalendarForm    ──POST /api/bookings ─────────────────────▶ 1. zod validation
                                                            2. re-check freebusy for each slot
                                                            3. Firestore transaction: lock docs
                                                               slots/{YYYY-MM-DD_HH:MM}
                                                            4. calendar.events.insert (per slot)
                                                            5. Firestore bookings/{id} (Admin SDK)
                                                            6. notify Wojtek (push + e-mail), confirm receipt to client
   ◀── { bookingId, status } ──────────────────────────────┘
```

### 3.3 API

`GET /api/availability?from=2026-01-05&to=2026-02-04&duration=90`

```json
{
  "timeZone": "Europe/Warsaw",
  "days": [
    { "date": "2026-01-05", "starts": ["13:00", "13:30", "15:30"] },
    { "date": "2026-01-06", "starts": [] }
  ]
}
```

- One request for the whole 30-day window, cached in the browser with
  TanStack Query (`staleTime` ≈ 60 s) and on the server for ≈ 30 s per window.
- Invalidate the client cache after a successful booking.
- Days with an empty `starts` array are rendered greyed-out in the day picker,
  so the visitor sees at a glance where there is room.

`POST /api/bookings`

```json
{
  "slots": [{ "date": "2026-01-05", "start": "13:00", "durationMinutes": 90 }],
  "contact": { "fullName": "...", "email": "...", "phone": "+48 ..." },
  "school": "Liceum", "classSemester": "2", "where": "online",
  "additionalInfo": "..."
}
```

Responses: `201 { bookingId }`, `409 { conflicts: ["2026-01-05 13:00"] }`
when a slot was taken in the meantime (the UI re-fetches availability and asks
the visitor to pick again), `400` on validation errors.

### 3.4 Business rules live in one server file

`src/server/bookingConfig.ts`:

```ts
export const bookingConfig = {
  timeZone: "Europe/Warsaw",
  workingHours: { 0: [10,16], 1: [13,21], 2: [15,21], 3: [12,21], 4: [12,20], 5: [13,20], 6: null },
  stepMinutes: 30,
  durations: [60, 90, 120],
  bufferMinutes: 0,        // gap required between lessons
  minLeadHours: 12,        // earliest bookable start from "now"
  horizonDays: 30,
  maxSlotsPerBooking: 10,
};
```

The frontend asks the server for availability and never computes it. The
duration options can also be served from `GET /api/config` so they are never
duplicated.

### 3.5 Time zones

- All slot arithmetic happens on the server in `Europe/Warsaw` using
  `date-fns-tz` (`zonedTimeToUtc` / `utcToZonedTime`). No hard-coded offsets.
- The API exchanges **date + local time strings** plus the zone name, which is
  unambiguous and matches what the visitor sees.
- Busy intervals are clipped to the day being computed and compared as minutes
  since midnight, not as strings.
- The UI labels times as "czas polski" so a visitor abroad is not confused.

### 3.6 Preventing double bookings

1. **Re-check** `freebusy` for the exact slot right before inserting.
2. **Firestore transaction** on a lock document `slots/{date_start}` created
   atomically; if it already exists the request gets `409`. This closes the
   window between two visitors submitting the same slot within the same second.
3. **Insert the Calendar event**; store `eventId` on the booking. If the insert
   fails, delete the lock doc.

Because availability is derived from Calendar, a lock doc only has to live until
the event exists (plus a short TTL for failed requests).

### 3.7 Confirmation model: Wojtek approves every request

Decided: nothing is final until Wojtek acts. A request blocks the slot at once
(tentative event) so two clients cannot ask for the same time, but the client
is told "zgłoszenie przyjęte, czekaj na potwierdzenie", not "zarezerwowane".

A request may contain **up to 10 slots** (several lessons at once). Each slot
is reviewed on its own, so Wojtek can approve three, reject one and propose a
different hour for another.

Slot status machine:

```
requested ──approve──▶ approved
    │
    ├──reject───────▶ rejected          (tentative event deleted, slot free again)
    │
    └──propose(newTime)──▶ proposed ──client accepts──▶ approved
                                 └──client declines──▶ rejected
                                 └──48 h no answer───▶ expired (event deleted)
```

- `propose`: the old tentative event is deleted and a new tentative event is
  created at the proposed time (so the proposed slot is held). The client gets
  an e-mail with "Akceptuję" / "Nie pasuje" links signed with a token.
- Every transition updates the Calendar event (title, description with client
  data) and the Firestore booking, and sends the matching e-mail to the client.
- Request-level status is derived: `pending` while any slot is `requested` or
  `proposed`, otherwise `closed`.

### 3.8 Google credentials: service account vs. the tutor's OAuth token

| | Service account (current) | OAuth 2.0 refresh token of the tutor's Google account |
|---|---|---|
| Setup | Already done; share the calendar with the SA with "Make changes to events". | One-time consent screen; app must be published (Calendar is a sensitive scope → Google verification for production). |
| Read free/busy | ✅ | ✅ |
| Create events | ✅ | ✅ |
| Invite the client as attendee (Google sends invite + reminders) | ❌ not without Workspace domain-wide delegation | ✅ |
| Create Google Meet link | ❌ | ✅ |

Recommendation: **keep the service account** for v2 and send confirmation
e-mails ourselves (Nodemailer with a Gmail app password, or Resend / Brevo
free tier). Put the Meet / onsite address in the e-mail body. Move to OAuth only
if automatic Google invites become a must.

### 3.9 Hosting the backend

Two paths, same Express code either way:

- **Firebase (coherent with Firestore):** Cloud Functions 2nd gen exporting the
  Express app, Firebase Hosting serving `dist/` with a rewrite `/api/** →`
  function, secrets in Firebase Secret Manager, Firestore Admin SDK for writes.
  `firebase-functions` is already a dependency.
- **Standalone Node host** (Render, Railway, Fly): run `src/server.ts`, serve the
  built SPA from the same process, env vars for secrets.

Either way the server owns all Firestore writes. Clients (visitors) get no
Firestore access at all; the owner panel gets **read** access to `bookings`
when signed in as Wojtek (see 3.11).

### 3.10 Security and hygiene

- Firestore rules: `allow read, write: if false;` for `meetings`/`bookings`
  from clients. Only the Admin SDK writes.
- Rate limit `POST /api/bookings` per IP; add a honeypot field or Cloudflare
  Turnstile if spam appears.
- Zod schema shared between `CalendarForm` and the server (`src/shared/`).
- Remove the `console.log`s of config and credentials.
- Delete `Calendar.tsx` / `GoogleCalendarEmbed.tsx` and `CustomHourPicker.tsx`
  if the embed is abandoned.

### 3.11 Owner panel and instant notifications — **implemented (v2 branch)**

Route `/admin` in the same React app (code-split, visitors never download it).

**Access**

- Google sign-in (Firebase Auth). Only e-mails listed in `VITE_ADMIN_EMAILS`
  get in; the same list lives in `firestore.rules → isOwner()`.
- Without Firebase config (or with `VITE_ADMIN_DEMO=true`) the panel runs on
  local sample data with a visible **DEMO** badge, so the UI can be reviewed
  before the backend is wired. Clicking the badge resets the sample data.

**Tabs**

| Tab | What it does |
|-----|--------------|
| **Pulpit** | Start page. 28-day tiles (visits, requests, lessons, payments) against the previous 28 days; *Wymaga uwagi* (pending slots, debts, prepayments running out, clients without a lesson for 21+ days); approved lessons for the next 7 days; visits per day; money per month. |
| **Zgłoszenia** | Live list of requests from Firestore `meetings`. Filter chips *Nowe / Zaakceptowane / Odrzucone / Wszystkie* with counts. Each slot has **Akceptuj**, **Odrzuć**, **Inna godzina** (date + time → status *Zaproponowano*, plus **Kopiuj SMS** which puts a ready Polish message in the clipboard). Accepting a slot links or creates the client card. **+ Rozliczenie** jumps to the ledger with the lesson prefilled. |
| **Klienci** | Client cards: code, name, lessons count, last lesson, **current balance** (red = owes, green = prepaid). Expand for full contact data, notes, edit form, last entries and a shortcut to add a ledger entry. |
| **Rozliczenia** | The accounting ledger (below). |
| **Statystyki** | Website and lesson statistics (3.12). |

**Ledger table** — `DATA · KLIENT · GODZINA · CENA · PŁATNOŚĆ · SALDO · INFO`

- *Klient* shows initials + short code (e.g. `GW K-001`); hovering shows the
  full name.
- *Płatność* shows the amount paid with this entry and the method
  (Gotówka / BLIK / Przelew / Nieopłacone).
- *Saldo* is the client's running balance right after that row:
  `Σ wpłaty − Σ ceny`. Negative = the client owes, positive = prepaid credit.
  Computed over the whole history, so filters never distort it.
- *Info* hovers a preview of the note; clicking expands the row with phone
  (tap-to-call), e-mail, address, school, notes, and Edit / Delete.
- Summary tiles for the current filter: lessons, charged, collected, cash,
  BLIK, transfer. **Do zapłaty łącznie** and **Nadpłaty łącznie** are the clients'
  balances from their whole history; only the client filter narrows them.
- Filters: month, client, payment method, free-text search. **Eksport CSV**
  (semicolon-separated, opens in Excel PL).
- Entry form: client, date, time, duration 1h/1.5h/2h or *tylko wpłata*
  (payment without a lesson), rate 80/120/140 zł/h → price auto-filled and
  editable, amount paid (with "= cena" shortcut), method, note.

**Reviewing a slot**

- After *Inna godzina*, **Klient się zgodził** accepts the new hour (the original one is
  shown as "zmieniono z").
- A slot that overlaps another live request shows who it clashes with.
- Every decision has a ready reply: copy it, open it as an e-mail, or as an SMS on a phone.
- Accepted and proposed hours are written to `busy/{bookingId}_{slotId}` as
  `{ date, start, durationMinutes }` in the same batch as the decision. The public calendar
  reads that collection next to `/api/freebusy`, so those times disappear for other clients.
  Rejecting frees them. No names are stored there, because it is publicly readable.

**Public calendar rules** (`src/booking/schedule.ts`, unit tested)

- A lesson can only start where its whole length fits before closing and between busy times.
- All-day and overnight Google events block the matching part of each day.
- Up to 10 slots per request, several per day allowed.
- If a source cannot be read, the client is told that the time still needs confirming.

**Notifications while the panel is open**

- Tab title shows `(n)` pending slots; the *Zgłoszenia* tab has a badge.
- "🔔 Włącz powiadomienia" asks for browser permission; afterwards every new
  request that arrives through `onSnapshot` shows a system notification.
- Push to a closed phone (FCM) and e-mail remain planned, see below.

**Data model (Firestore)**

```
meetings/{id}            // written by the public form, unchanged shape
  review: { [slotId]: { status, proposed?: {date, start}, decidedAt } }   // added by panel
  clientId                                                                // added by panel

clients/{id}   { code, fullName, phone, email, address, school, classSemester, notes, createdAt }
ledger/{id}    { date, clientId, start, end, price, paid, method, note, createdAt }
```

Security rules: `firestore.rules` in the repo (deploy with
`firebase deploy --only firestore:rules`). Visitors can only *create*
`meetings` / `contact` / `visits` and read `busy`; everything else is owner-only.

Code: `src/admin/` — `data/` (types, repository interface, Firestore and demo
implementations, `ledgerMath.ts` with unit tests), `pages/`, `auth/`.

### 3.12 Statistics — **implemented (v2 branch)**

`/admin/statystyki/strona` and `/admin/statystyki/lekcje`. The period (7 days, 28 days,
12 weeks, 12 months) applies to the whole page and is kept in the address. The first three
are whole weeks compared with the weeks just before; 12 months is compared with a year
earlier. The comparison is hidden when history does not cover the earlier period.

| View | Contents |
|------|----------|
| **Strona WWW** | Visits, forms sent, conversion, engaged visits, visits over time, booking funnel with its weakest step, sources with conversion, weekday × hour heatmap, sections reached, devices, actions, campaign link builder (`utm_source`). |
| **Lekcje i finanse** | Payments, lessons and hours, average per hour, active / new / returning clients, revenue per client, acceptance rate, response time, charged vs paid, top clients, teaching hours heatmap, payment methods, who sends requests. |

Definitions

- *Visit* = one page load. *Engaged* = 15 s, or a second section, or any action.
- *Conversion* = visits that sent the booking or the contact form ÷ visits.
- *Returning* = clients with a lesson in both periods ÷ clients of the previous period.
- Dates and hours are Europe/Warsaw.

**Visit counter** (`src/analytics/`) writes one document per page load:

```
visits/{randomId}  { startedAt, device, source, sections[], events[], seconds }
```

It stores nothing on the visitor's device and saves no name, IP, user agent or full
referrer. It skips bots, Do Not Track / Global Privacy Control, `/admin`, and any device
where the owner has signed in to the panel. The document is created and extended straight from the browser, so
the rules check its shape, but someone determined could still send fake visits. Firebase App
Check would raise that bar. Mention the counter in the site's privacy policy.

Cost: about 2 to 5 Firestore writes per visit. The panel reads at most 10 000 visits per
load and keeps them for 5 minutes.

**Before it works live:** deploy `firestore.rules` with the owner's real e-mail in
`isOwner()`. Until then visits are refused silently and the page shows an error message.

## 4. Implementation plan

| Phase | Work | Outcome |
|-------|------|---------|
| 0 | Commit `src/server.ts` + routes. Fix the `+01:00` offset. Move `WORKING_HOURS`, durations and the 10-slot limit to `bookingConfig.ts` on the server. | Shared, correct backend baseline. |
| 1 | `GET /api/availability` for a date range; client uses TanStack Query; grey out full days; delete per-day fetch. | Fast, accurate availability UI. |
| 2 | `POST /api/bookings`: validation, freebusy re-check, lock docs, tentative `events.insert`, Admin SDK write, e-mail to Wojtek, receipt e-mail to client. Lock down Firestore rules. | Requests block slots instantly; Wojtek is informed. |
| 3 | ~~Owner panel~~ **done**: `/admin` with Zgłoszenia / Klienci / Rozliczenia, Google sign-in, demo mode, unit + e2e tested. Remaining: client accept/decline links and status e-mails (needs the server). | Full approval loop. |
| 4 | Web push (FCM) + PWA install; 48 h expiry job for unanswered proposals. | Instant notifications on the phone. |
| 5 | Optional: Telegram/SMS channel, Calendar push notifications → status sync when Wojtek deletes an event directly in Calendar. | Operations polish. |

## 5. Decisions

Decided:

- Wojtek approves, rejects or proposes a new hour for every slot (3.7).
- Up to 10 slots per request; each slot reviewed individually.
- Owner panel at `/admin` with live list, accounting ledger with running balance, browser notifications (3.11) — built.

Still open:

1. Service account + own e-mails, or OAuth for Google invites / Meet links (3.8)?
2. Hosting: Firebase Functions or a standalone Node host (3.9)?
3. Rule values: buffer between lessons, minimum lead time (same-day requests allowed?).
4. How long a proposed hour waits for the client before it expires (48 h suggested).
5. Which e-mail sender to use (Gmail app password via Nodemailer, Resend, Brevo).
