# Domain values and formatting (`DOM-`)

Each helper below is **specified now and built with its first use** (knip fails on unused exports). The file it will live in is named.

### DOM-MONEY-1 · Money is integer paise  `[review]`
**Rule.** Store and compute money as integer paise (`amountPaise`; `int`/`bigint` in the DB). No floats anywhere. Display through `formatMoney` in `packages/shared/src/domain/money.ts`, using `Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" })`.
**Why.** Floating point cannot represent rupees exactly.
**Do / Don't.** `amountPaise: 45000` → `₹450.00` / `amount: 450.0`.
**Exceptions.** none.

### DOM-PHONE-1 · Phone is E.164  `[test: packages/shared/test/auth.test.ts]`
**Rule.** Stored and sent as E.164 (`mobileE164`). Input is normalized with `packages/shared/src/auth/mobile.ts` (it moves to `domain/phone.ts` when a second use appears). Displayed as `+91 98765 43210`.
**Why.** One canonical form makes matching and WhatsApp delivery reliable.
**Do / Don't.** `+919876543210` stored / `98765 43210` stored.
**Exceptions.** none.

### DOM-NAME-1 · One `fullName`  `[review]`
**Rule.** A person has one `fullName`, trimmed with whitespace collapsed and case preserved. No first/last split in the MVP. Server-side search is case- and diacritic-insensitive.
**Why.** Name structures vary across regions and families; splitting loses information.
**Do / Don't.** `fullName` / `firstName`, `lastName`.
**Exceptions.** none.

### DOM-DATE-1 · Instants vs calendar days  `[review]`
**Rule.** Instants are `timestamptz` / ISO UTC. Calendar days are the server-computed `clinicDate` (`YYYY-MM-DD`) (ADR §8). Display always uses the clinic's timezone (`clinic.timezone` from `/v1/me`) through `formatClinicDate` and `formatClinicTime` in `apps/web/src/lib/format.ts`, e.g. `20 Dec 2026`, `3:45 pm`, with the locale from i18n. Never use `toLocaleString()` or raw `new Date()` arithmetic in components.
**Why.** A clinic's day is not the browser's day.
**Do / Don't.** `formatClinicTime(visit.createdAt, clinic.timezone)` / `new Date(x).toLocaleString()`.
**Exceptions.** Tests.

### DOM-NUM-1 · Digits and language  `[review]`
**Rule.** Use Western Arabic digits in both `en` and `hi`. Hindi UI strings are in Devanagari. Patient-entered data is stored exactly as typed; no transliteration in the MVP.
**Why.** Consistent, searchable data and readable numbers.
**Do / Don't.** `45` in both languages.
**Exceptions.** none.

### DOM-ID-1 · IDs  `[review]`
**Rule.** IDs are UUIDv7 from `packages/shared/src/ids.ts`. Never show a UUID to users; human-facing codes (the clinic `code`) are separate fields.
**Why.** UUIDs are not for people; v7 keeps indexes and cursors ordered by time.
**Do / Don't.** Show `clinic.code` / show `clinic.id`.
**Exceptions.** none.

### DOM-STATE-1 · State machines live in shared  `[review]`
**Rule.** A status machine is defined once in `packages/shared/src/domain/` with a transition table used by the API (to validate) and by the UI (to enable buttons).
**Why.** The rules cannot differ between server and client.
**Do / Don't.** `canTransition(from, to)` imported by both / a copy in the UI.
**Exceptions.** none.
