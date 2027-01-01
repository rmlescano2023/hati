# Spec: Payment details on the SOA and in Collection, and saved details (Track A, 0.14.0)

Tech-lead, 2026-12-07. Code read at `origin/main` 9dd03d0 (0.13.3).

Requirements: [`payments-notifications-friends-requirements.md`](payments-notifications-friends-requirements.md).
This track covers F1 (US-F1.1 to US-F1.5) and F3 (US-F3.1 to US-F3.3): AC-F1.1 to AC-F1.38, with
AC-F1.1a, AC-F1.28a, AC-F1.31a and AC-F1.36a, and AC-F3.1 to AC-F3.18.

- **Built on:** [`payments-notifications-friends-foundation.md`](payments-notifications-friends-foundation.md)
  (schema and types). Its section 9 says which files this track owns.
- **Branch:** `feature-payment-details`, from `feature-pnf-foundation` once the foundation code is
  pushed.
- **Runs alongside:** Track B ([`notifications.md`](notifications.md)).
- **Merged later by:** Track C ([`friends.md`](friends.md)), which also mounts Saved contacts and
  adds the friend source.

## 1. Summary

At Finish, the organizer sees each receiver with the payment details Hati found:
- **who:** every creditor of a Final Settlement line;
- **sources, in order:** their own Profile, then a friend, then a saved contact;
- **what they can do:** fix the details, and save them for next time.

The details are fixed onto the session as `pay_to` by the finishing save. The server keeps only
receivers, and only methods that validate. Every SOA of the session prints them in a new "How to
pay" section under Net Balances. A debtor's "You owe" line in Collection gets a "How to pay" link
that shows the same details.

Each user keeps up to 3 methods of their own in Profile. Saved contacts hold details for people who
aren't on Hati. In those lists, and on Track C's Friends on Hati, numbers are masked until the user
taps Show (owner answer 3, AC-M1 to AC-M8). The "How to pay" dialog and the SOA show them in full.

The QR encoder grows from version 10 to version 18, so real QR Ph payloads (up to 512 characters)
can be redrawn. No amount changes anywhere.

Owner overrides carried through:
- **Receivers come from the settlement lines** (N5, BR-PD1), in the browser and on the server.
- **QR uploads accept QR Ph only, with a valid CRC.**
- **Details are snapshotted at Finish.**
- **Saving back targets the matched contact's id** (N2).
- **Numbers are masked in lists only** (owner answer 3, 2026-12-07). This track owns the mask
  helpers, Profile's list, the contact editor's list and Saved contacts. Track C uses the helpers
  on Friends on Hati. **Masking is display only: it is not access control.** The server's privacy
  filter (architect 5.4, BR-SD6) is unchanged, and the full numbers still reach every browser that
  is allowed them, as before. Nothing in the API changes for it.

## 2. Layers touched

| Layer | File | Change | Reuse |
|---|---|---|---|
| Lib | `src/lib/payMethods.ts` **(new, DOM-free)** | Validators, normalisers, the EMV and CRC check, formatters, field messages (section 5.1) | `normaliseProfileName`'s control-character rule |
| Lib | `src/lib/payees.ts` **(new, DOM-free)** | `receiversOf`, `resolvePayees`, `payToFor`, `saveTargets` (section 5.2) | `settlementPairs`, `matchMember` and `sortNames` from `collection.ts` and `format.ts` |
| Lib | `src/lib/qr.ts`, `qr.fixtures.ts` (regenerated), `qr.test.ts` | Versions 11 to 18 (section 5.3) | The script in `joined-sessions-3.md` §8.2 |
| Lib | `src/lib/storage.ts` | `parseSession` keeps a valid `payTo` | `parsePayTo` |
| Lib | `src/lib/soaName.ts` | Append `payQrFileName(member, label)` | `fileSafeName` |
| API | `api/_validate.ts` (append at the end) | `parsePayMethodsUpdate`, `finishPayTo`, `parseContactsInput`, `parseContactIdQuery` | `payMethods.ts`, `payees.ts`, `cleanNicknames` |
| API | `api/user.ts` | GET adds `payMethods`; PATCH gains a `{ payMethods }` branch | The existing PATCH lock pattern |
| API | `api/sessions/[id].ts` | The finishing save writes `pay_to` | `finishDueDate`'s precedent |
| API | `api/_shared.ts` | `pay_to` in both `loadSessions` selects and in `base()` | |
| API | `api/contacts.ts` **(new function, 9th of 11)** | GET, PUT and DELETE (section 4.4) | `getUserId`, `ensureUser`, `pool` |
| Client state | `src/context/ProfileContext.tsx` | `payMethods`, `savePayMethods`, `reportSaveError`; `patch` applies only the fields a response carries | |
| Client state | `src/context/SessionsStoreContext.tsx`, `AppDataContext.tsx` | `closeSession(…, payTo)` stores `payTo` on the finishing copy | |
| Client state | `src/hooks/useContacts.ts` **(new)** | Load, save (PUT) and remove | `authorisedFetch`, `withDeadline` |
| UI | `src/components/payments/` **(new)**: `MethodDialog.tsx`, `MethodList.tsx`, `MethodDetails.tsx`, `PayDetailsDialog.tsx` (+ `.module.css`) | The method editor, a list of methods, the read-only view, and the Finish row editor | `ModalDialog`, `Button`, `QrCode`, `readQrImage`, `QR_UPLOAD_MAX_BYTES` |
| UI | `src/components/shared/ModalDialog.tsx` | `onCancel` calls `e.stopPropagation()` | |
| UI | `src/components/summary/FinishSessionDialog.tsx` (+ css), `CloseSessionButton.tsx` | The "How to pay" block, and save for next time | `MePicker`, `useProfile`, `useContacts` |
| UI | `src/components/profile/ProfileDialog.tsx` (+ css) | The "Payment details" section | `MethodList` |
| UI | `src/components/friends/ContactsSection.tsx` **(new)** + `ContactEditorDialog.tsx` | Saved contacts, mounted by Track C | `ProfileDialog`'s other-names editor pattern |
| UI | `src/components/collection/LineRow.tsx` (+ css), `CollectionCard.tsx`, `HowToPayDialog.tsx` **(new)**, `saveQr.ts` | The "How to pay" link and dialog, and the `collection-you-owe` target | `makeQrPng`, `canShareFile`, `downloadBlob` |
| UI | `src/components/summary/ExportSoaButton.tsx`, `src/pages/HistoryDetailPage.tsx`, `src/App.tsx` (`startFinishSoa` and the `onClosed` handler only) | Pass `payTo` to the SOA | |
| PDF | `src/pdf/HowToPaySection.tsx` **(new)**, `SoaDocument.tsx`, `downloadSoa.ts`, `styles.ts` | The section | `encodeQr`, `qrPath`, as in `InviteBlock` |
| Tour | `src/components/onboarding/targets.test.ts` | Recognise the two-value target form | |
| Tests | Section 8 | | |

## 3. Data model

Foundation only. This track reads and writes:
- `users.pay_methods`;
- `expense_sessions.pay_to`;
- `contacts`.

## 4. API contract

All routes:
- authenticate with `getUserId`: 401 `{ error: 'Not signed in.' }` without a user, and 500
  `{ error: 'Auth is misconfigured.' }` when Clerk throws;
- answer a wrong method with 405 and `Allow`;
- parse their body in `api/_validate.ts`;
- use `pool.sql` or `client.sql`.

### 4.1 `GET /api/user`

Adds `payMethods: PayMethod[]` to the existing body: the stored `pay_methods`, or `[]` when null.
Add `pay_methods` to the select.

### 4.2 `PATCH /api/user` with `{ payMethods }`

A body that has a `payMethods` key is the methods branch. It must have no other key, otherwise 400
`{ error: 'Malformed profile.' }`. Every other body goes through the existing names branch,
unchanged.

- **Validation** (`parsePayMethodsUpdate(raw)`): the body is `{ payMethods: PayMethod[] }`, with 0 to
  3 methods, each passing `parsePayMethod`, and distinct ids.
  - A method of type `qr` whose `qr` text fails `qrProblem` is 400
    `{ error: "This isn't a payment QR.", code: 'invalid_qr' }`.
  - Anything else malformed is 400 `{ error: 'Malformed payment details.', code: 'invalid_method' }`.
- **Write:** `ensureUser`, then
  `update users set pay_methods = ${JSON.stringify(list)}::jsonb where id = ${userId}`. An empty
  list is stored as `[]`. No lock is needed: the methods are replaced whole.
- **200** `{ payMethods }`, the normalised list as stored.

### 4.3 `PUT /api/sessions/:id` (the finishing save)

The request body is unchanged. `payTo` rides on the session body as `dueDate` does.

In the draft path, next to `dueDate`:

```ts
// Stored only by the save that finishes the session. Non-receivers and invalid methods are
// dropped, never a 400, so Finish is never blocked (BR-PD5). Any other draft save writes null,
// which changes nothing because a draft never has one.
const payTo = session.status === 'closed' ? finishPayTo(session.payTo ?? null, session) : null;
```

The `update` gains `pay_to = ${payTo === null ? null : JSON.stringify(payTo)}::jsonb`. The finished
path above it never mentions `pay_to`, so no later save can set, restore or wipe it (BR-PD3).

`finishPayTo(raw, session)` in `_validate.ts` is `payToFor(raw, receiversOf(session))` (section
5.2). `receiversOf` runs over the body's members and records, which are exactly what this same
transaction stores. **This is the owner's receiver rule on the server (N5, AC-F1.36a): the creditors
of `settlementPairs`, never `getNetBalances`.**

Status codes are unchanged: 200, 400 (malformed session or practice id), 401, 404, 405.

### 4.4 `/api/contacts` (new; 11 functions in total once B and C land)

The caller's own contacts. Every query has `where user_id = ${userId}`, so no other account can
read or change one (AC-F3.18).

| Method | Request | Success | Errors |
|---|---|---|---|
| GET | none | 200 `{ contacts: Contact[] }`, ordered by `lower(name)` | none |
| PUT | `{ contacts: Contact[] }`, 1 to 50 entries, upserted in one transaction | 200 `{ contacts: Contact[] }`, the caller's full list after the write, ordered as GET | 400 `{ code: 'invalid_method' }` or `{ error: 'Malformed contacts.' }`; 404 `{ code: 'not_found' }`; 409 `{ code: 'name_taken', name }`; 409 `{ code: 'too_many_contacts' }` |
| DELETE | `?id=ct_…` | 204, whether or not it existed | 400 for a malformed id |

**`parseContactsInput(raw)`:**
- an array of 1 to 50 entries;
- each entry has:
  - `id` matching `/^ct_[A-Za-z0-9]{1,64}$/`;
  - `name` that `normaliseProfileName` keeps (non-null);
  - `nicknames`: an array of at most `NICKNAMES_MAX` strings, cleaned with
    `cleanNicknames(nicknames, name)`;
  - `methods` passing `parsePayMethods`;
- no id and no `lower(name)` repeats within the request.

A method failure is 400 `invalid_method`; any other failure is 400 `Malformed contacts.`.

**PUT transaction:**
1. `ensureUser`, then `begin`.
2. For each contact:

   ```sql
   insert into contacts (id, user_id, name, nicknames, methods)
   values (${c.id}, ${userId}, ${c.name}, ${nicknames}::text[], ${methods}::jsonb)
   on conflict (id) do update
     set name = excluded.name, nicknames = excluded.nicknames,
         methods = excluded.methods, updated_at = now()
     where contacts.user_id = ${userId}
   returning id
   ```

   - **No row returned:** the id belongs to another account. Roll back; 404 `not_found`.
   - **A unique violation** (`err.code === '23505'`, any constraint): roll back. This catch is the
     only place a database error becomes a 4xx. It is 409
     `{ error: 'You already have a contact named {name}.', code: 'name_taken', name }` for the
     contact being written.
3. `select count(*)::int from contacts where user_id = ${userId}`. Over 200: roll back; 409
   `{ error: 'You can save up to 200 contacts.', code: 'too_many_contacts' }` (AC-F3.16).
4. Commit, then select and return the list.

**DELETE:** `delete from contacts where id = ${id} and user_id = ${userId}`, then 204.

### 4.5 `loadSessions` (`api/_shared.ts`)

- Add `pay_to` to the owned select and `s.pay_to` to the joined select.
- `SessionRow` gains `pay_to: PayTo | null`.
- `base()` adds `payTo: s.pay_to ?? null`. It is always sent, null for none, as `dueDate` is, so the
  change check sees it.
- `participantView` spreads the session, so a joined member gets `payTo` too (BR-PD7).
- `stateText` covers it without change.
- The invite preview (`outcomeFor`) never uses `loadSessions`, so it can never carry details
  (AC-F1.37). **A reviewer checkpoint:** no change to `outcomeFor` or `InvitePreview`.

## 5. Business logic

### 5.1 `src/lib/payMethods.ts` (DOM-free, imported by `api/` with `.js` suffixes)

**Constants:**

```ts
export const PAY_METHODS_MAX = 3;
export const QR_TEXT_MAX = 512;
export const LABEL_MAX = 30;
export const BANK_MAX = 60;
export const ACCOUNT_NAME_MAX = 80;
export const PAY_METHOD_ID = /^pm_[A-Za-z0-9]{1,64}$/;
export const PROVIDER_LABEL: Record<EwalletProvider, string> = { gcash: 'GCash', maya: 'Maya' };
```

**Text fields** (label, bank, account name):
- `tidyText(raw)`: control characters become spaces (`/\p{Cc}/gu`, which keeps NUL out of
  Postgres), then the text is trimmed;
- runs of spaces inside are kept, and the case is kept as typed (BR-SD3);
- the length is counted in code points (`Array.from`).

**Account number:**
- `normaliseAccountNumber(raw)`: remove `[\s-]`; valid only as `/^\d{4,34}$/`. Returns the digits or
  null.

**Mobile number:**
- `normaliseMobile(raw)`: remove `[\s\-().]`, then match `/^(?:\+?63|0)?(9\d{9})$/`. Returns
  `'0' + group1`, or null. That gives `09171234567` from `0917 123 4567`, `+63 917 123 4567`,
  `639171234567` and `9171234567` (AC-F3.4).

**Display:**
- `formatMobile('09171234567')` is `'0917 123 4567'` (4, 3 and 4 digits).
- `formatAccountNumber(digits)` groups in fours from the left, with spaces.

**Masked display** (owner answer 3; next to the two formatters above, in the same file):
- `MASK = '•'` (U+2022).
- `maskAccountNumber(digits)` is `formatAccountNumber(digits)` with every digit except the last 4
  replaced by `MASK`, keeping the spaces (AC-M1):
  - `'123456789012'` → `'•••• •••• 9012'`;
  - `'1234567890'` → `'•••• ••78 90'`, since the grouping still runs from the left;
  - a 4-digit number shows in full: `'1234'` → `'1234'`.
- `maskMobile(mobile)` keeps the first 4 and the last 4 digits and masks the 3 between (AC-M2):
  `'09171234567'` → `'0917 ••• 4567'`.
- Both take the stored, normalised value. Neither is used anywhere a payer pays from: the "How to
  pay" dialog, the SOA, Copy and the method editor's fields always use the full value (AC-M6,
  AC-M7).

**The QR Ph check:**
- `qrProblem(text)` returns `null` (fine), `'notPayment'` or `'tooLong'`, in this order:
  1. any character outside printable ASCII (0x20 to 0x7E) is `'notPayment'`;
  2. `parseEmv(text) === null` is `'notPayment'`;
  3. `text.length > QR_TEXT_MAX` is `'tooLong'`.
- 512 characters is 512 bytes, which always fits version 18 (560 bytes), so "fits the encoder"
  needs no separate check.

**`parseEmv(text): Map<string, string> | null`**, EMVCo merchant-presented TLV at the root level:
- **Walk from index 0:**
  - every field is a 2-digit numeric id, then a 2-digit numeric length from 01 to 99, then exactly
    that many characters;
  - a short or non-numeric header, a length of 00, or a value running past the end is null.
- **The first field must be id `00` with value `01`,** so the text starts `000201`.
- **The last field must be id `63`, length `04`, value `/^[0-9A-Fa-f]{4}$/`,** ending exactly at the
  end of the text.
- **CRC:** CRC-16/CCITT-FALSE over the ASCII bytes of `text.slice(0, -4)` (which ends in `6304`):
  - polynomial 0x1021, initial value 0xFFFF, no reflection, no final XOR;
  - written as 4 uppercase hex digits and compared with the field's value uppercased;
  - a mismatch is null.
- Returns the root fields by id; a repeated id keeps the first.
- **Test vectors:**
  - `crc16('123456789')` is `0x29B1`;
  - this synthetic payload (131 characters, fictional account) passes:

    ```
    00020101021127580012com.p2pqrpay0111GXCHPHM2XXX0208999644030411091712345675204601653036085802PH5914JUAN DELA CRUZ6006MANILA6304FA33
    ```

    The same text with its last character changed to `4` fails.
- `merchantName(text)`: the trimmed value of root field `59`, or null. It pre-fills Account name
  (AC-F3.2, A6).

**Validation:**
- `parsePayMethod(raw): PayMethod | null` normalises, then validates:
  - `id` matches `PAY_METHOD_ID`;
  - `type` is one of the three;
  - `accountName` is 1 to 80 characters after `tidyText`;
  - `qr`: `label` 1 to 30, and `qrProblem(qr) === null` (the QR text isn't tidied);
  - `bank`: `bank` 1 to 60, and `normaliseAccountNumber` is non-null;
  - `ewallet`: `provider` is `gcash` or `maya`, and `normaliseMobile` is non-null.
- It returns the method with normalised fields and no extra keys.
- `parsePayMethods(raw): PayMethod[] | null` (strict): an array of at most 3, every entry valid,
  ids distinct. Used by the PATCH, the contacts PUT and nothing lenient.
- `parsePayTo(raw): PayTo | null` (lenient, never refuses):
  - a non-array is null;
  - for each entry with a string `member` and an array `methods`, keep the methods `parsePayMethod`
    accepts, drop repeated ids, and cut to the first 3;
  - drop entries left with none, and drop a repeated member after its first;
  - null when nothing is left.

**Field messages** (`methodProblems(draft)`), for the form (AC-F3.1, BR-SD3). The draft holds the
raw strings the form has. Messages, verbatim:

| Field | Empty | Too long or invalid |
|---|---|---|
| label | "Add a label, like GCash or BPI." | "Keep the label to 30 characters." |
| bank | "Add the bank's name." | "Keep the bank's name to 60 characters." |
| accountName | "Add the account name." | "Keep the account name to 80 characters." |
| accountNumber | "Enter 4 to 34 digits. Spaces and dashes are fine." | (the same) |
| mobile | "Enter a Philippine mobile number, like 0917 123 4567." | (the same) |
| qr (none uploaded yet) | "Upload the QR image." | |

The upload messages (AC-F3.3) are `QR_UPLOAD_MESSAGES`, verbatim:

| Key | Message |
|---|---|
| `noQr` | "Couldn't find a QR code in that image. Try a clearer screenshot." |
| `notPayment` | "This isn't a payment QR. Upload the QR from your bank or e-wallet app." |
| `tooLong` | "This QR holds more than Hati can redraw. Add this account as a bank transfer or e-wallet instead." |
| `badImage` | "Couldn't open that image. Try a screenshot saved as PNG or JPEG." |
| `tooLarge` | "That image is too large. Try a screenshot of the QR instead." |
| `readerFailed` | "Couldn't load the QR reader. Check your connection and try again." |

**Summary text** (`methodSummary(m, masked = false)`), used by Finish rows, Profile and contacts:
- ewallet: `GCash · 0917 123 4567`, masked `GCash · 0917 ••• 4567`;
- bank: `{bank} · {formatAccountNumber}`, masked `{bank} · {maskAccountNumber}`;
- qr: `{label} · QR code`, the same either way.

The provider, bank and label are never masked (AC-M3). Finish rows always pass `masked = false`
(the Finish dialog isn't one of the masked lists; S24).

`showLabel(m)`, the `aria-label` of a method's Show button (AC-M8):
- ewallet: `Show the GCash number` (or Maya);
- bank: `Show the {bank} number`;
- qr: `Show the {label} QR`.

`copyText(m)` is the digits a Copy button copies: `m.mobile` or `m.accountNumber`.

### 5.2 `src/lib/payees.ts` (DOM-free)

```ts
/** Every member owed on at least one Final Settlement line, in Net Balances order (BR-PD1, N5). */
export function receiversOf(session: Pick<Session, 'members' | 'records'>): string[];
// = sortNames([...new Set(settlementPairs(session).map((p) => p.creditor))])

export type PayeeSource =
  | { kind: 'own' }
  | { kind: 'friend'; friendId: string; name: string | null }
  | { kind: 'contact'; contactId: string; name: string };

export type PayeeCandidate = {
  source: PayeeSource;
  methods: PayMethod[];
  /** 'nickname' when only one of the source's other names matched (AC-F1.8). */
  via: 'name' | 'nickname';
  /** The source's own spelling of the name or nickname that matched. */
  matched: string;
};

export type PayeeResolution =
  | { kind: 'found'; candidate: PayeeCandidate }
  | { kind: 'ambiguous'; candidates: PayeeCandidate[] }
  | { kind: 'none' };

export function resolvePayees(args: {
  receivers: string[];
  /** The organizer's own member: the MePicker's selection or the profile-name match; null for none. */
  me: string | null;
  own: PayMethod[];
  /** Accepted friends. Track A always passes []; Track C passes useFriends().friends. */
  friends: Pick<Friend, 'id' | 'name' | 'nicknames' | 'payMethods'>[];
  contacts: Contact[];
}): Record<string, PayeeResolution>;
```

**`resolvePayees` rules** (BR-MT1 to BR-MT5, AC-F1.3 to AC-F1.9):
1. **Own:** if `me` is a receiver and `own` is non-empty, `me` is found with source own
   (via `'name'`). `me` is then left out of the friend and contact levels (BR-MT3). If `own` is
   empty, `me` stays in play like any other receiver.
2. **Friends level:**
   - for each friend with at least one method:
     `hit = matchMember(open, { displayName: f.name, nicknames: f.nicknames })`, where `open` is
     the receivers still unresolved;
   - `matchMember` already gives a name hit priority, and counts a nickname only when the name hits
     nobody and exactly one receiver matches (BR-MT4);
   - record `(receiver, friend, via)`;
   - then for each receiver with hits:
     - exactly one name hit: found;
     - two or more name hits: ambiguous, among the name hits only;
     - no name hit and exactly one nickname hit: found (nickname);
     - two or more nickname hits: ambiguous, among the nickname hits.
3. **Contacts level:** the same, over the receivers that are still unresolved, using
   `{ displayName: c.name, nicknames: c.nicknames }`. A receiver found or made ambiguous at the
   friends level is never looked at here (AC-F1.7, BR-MT5).
4. **Everyone else** is none.
5. **`via`:** `matchMember` reports `'profile'` for a name hit; map it to `'name'`.
6. **`matched`:** for a name hit, the source's name; for a nickname hit, the first nickname `n` with
   `compareNames(n, receiver) === 0`.

**`payToFor(raw, receivers): PayTo | null`:**
- `parsePayTo(raw)`, then keep only entries whose member is in `receivers`;
- sort by `compareNames(member)`;
- null when empty.

The server's `finishPayTo` and the browser's pre-print filter both call it, so the first SOA equals
the stored snapshot (BR-PD6).

**`saveTargets(rows, me, contacts)`**, for save for next time (BR-MT6, N2, S7):
- it takes rows of `{ member, methods, edited, save, source }` and returns
  `{ profile: PayMethod[] | null; contacts: Contact[] }`;
- only rows with `edited && save && methods.length > 0` count;
- in this order:
  1. **`member === me`:** `profile = methods`. Your own details, whichever source filled the row.
  2. **Source a contact:** `{ ...thatContact, methods }`. The same id, name and nicknames
     (AC-F1.18).
  3. **Source a friend:** nothing. A friend's details are never saved (AC-F1.16).
  4. **Otherwise** (a None row, or one where "None of these" was chosen):
     - the existing contact whose name equals the member (`compareNames`), with `methods` replaced
       (AC-F1.19);
     - else `{ id: createId('ct'), name: normaliseProfileName(member), nicknames: [], methods }`.

     A member name that `normaliseProfileName` turns into null can't happen, because member names
     are never empty.

`createId` comes from `src/lib/id.ts`. `api/_validate.ts` imports `payees.ts` (for `finishPayTo`), so every
relative import in `payees.ts` and `payMethods.ts` carries a `.js` suffix, as `collection.ts`'s do;
`apiImports.test.ts` enforces it.

### 5.3 QR encoder to version 18 (`src/lib/qr.ts`)

Extend the tables with ISO/IEC 18004:2015 Table 9 (level M) and Annex E:

```ts
// versions 11 to 18, appended to BLOCKS
[30, 1, 50, 4, 51], [22, 6, 36, 2, 37], [22, 8, 37, 1, 38], [24, 4, 40, 5, 41],
[24, 5, 41, 5, 42], [28, 7, 45, 3, 46], [28, 10, 46, 1, 47], [26, 9, 43, 4, 44],
// versions 11 to 18, appended to ALIGNMENT
[6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66],
[6, 26, 48, 70], [6, 26, 50, 74], [6, 30, 54, 78], [6, 30, 56, 82],
```

These were checked while writing this spec:
- data codewords 254, 290, 334, 365, 415, 453, 507 and 563;
- total codewords 404, 466, 532, 581, 655, 733, 815 and 901, which match the standard.

So `QR_BYTE_CAPACITY` becomes:

```
[14, 26, 42, 62, 84, 106, 122, 152, 180, 213, 251, 287, 331, 362, 412, 450, 504, 560]
```

The rest of the encoder needs no change:
- `countBits` stays `version <= 9 ? 8 : 16`, since 16 bits holds to version 26;
- remainder bits (3 for versions 14 to 18) are left light by `placeCodewords`;
- `functionPatterns`, `drawInformation` and `versionWord` are generic.

Update:
- the file header, to say versions 1 to 18 and why: invite links and QR Ph payment codes;
- the `ALIGNMENT` and `BLOCKS` doc comments;
- the `encodeQr` comment, to say it throws past 560;
- the `RangeError` message, to `A QR here holds at most 560 bytes; this text is N.`

`versionWord` for 11 to 18 is `0x0bbf6, 0x0c762, 0x0d847, 0x0e60d, 0x0f928, 0x10b78, 0x1145d,
0x12a17` (Table D.1).

**Fixtures.** Regenerate `src/lib/qr.fixtures.ts` with the script in `joined-sessions-3.md` §8.2,
changed in three places only:
- `assert … 1 <= qr.version <= 18`;
- add to `TEXTS`:
  - `sized(214)`: the least that needs version 11;
  - `sized(560)`: the most version 18 holds;
  - the payload of section 5.1;
- the header comment names this spec as well.

The 14 existing entries must come out identical. Check with `git diff` that only additions appear.
If any existing entry changes, stop and report. Also report the new entries' versions and masks,
and run the `qrcode` package cross-check from §8.2 on them.

### 5.4 Money

No amount changes (requirements, section 1). The line dialog's "You still owe Dino ₱150.00" is the
line's `openCents` through `formatCents`. A zero open amount never shows the link (BR-PD8).

## 6. UI

Every phone-only rule sits inside `@media (max-width: 640px)`. Desktop changes only by gaining the
new controls. Every non-submit button inside a `<form>` is `type="button"` (`Button` defaults to
it). Inputs use the existing global input styles: 16px on phone, so iOS doesn't zoom.

### 6.1 Nested dialogs (applies to every dialog below)

A dialog opened from inside another dialog is still a React child of it.
- **Escape:** `ModalDialog`'s `onCancel` handler adds `e.stopPropagation()` after
  `e.preventDefault()`, so the inner dialog's Escape never closes the outer one.
- **Submit:**
  - `MethodDialog` renders through `createPortal(…, document.body)`, so its `<form>` is never inside
    Profile's or Finish's form in the DOM;
  - its `onSubmit` calls `e.stopPropagation()`, because React bubbles a portal's submit to the
    outer form's handler.
- **Clicks** need nothing: `ModalDialog`'s backdrop check compares `e.target` with its own element.

### 6.2 `MethodDialog` (`src/components/payments/MethodDialog.tsx`)

Props:
- `method: PayMethod | null` (null to add);
- `onSave(method)`;
- `onCancel()`.

Title "Add payment method" or "Edit payment method".

1. **Type:** a radio group (the `MePicker` option style) with "QR code", "Bank transfer" and
   "E-wallet". It defaults to E-wallet when adding. Switching type clears the other type's fields.
2. **Fields, in order** (table in US-F3.1). Each has a visible label and an error line under it
   (`role="alert"`, `aria-describedby`), shown only after Save is tried, then live as the user
   edits.
   - **QR code:**
     - "Upload QR image" opens a hidden `<input type="file" accept="image/*">`;
     - while reading, "Reading the QR…" shows (`role="status"`);
     - the file is refused with `tooLarge` over `QR_UPLOAD_MAX_BYTES`;
     - otherwise `readQrImage(file)` runs: `badImage`, `noQr` and `readerFailed` show their message;
     - a `found` text goes through `qrProblem`: `notPayment` or `tooLong` show their message;
     - after any refusal, whatever was there before is kept (AC-F3.3);
     - on success, `QrCode` shows the text as Hati will redraw it (AC-F3.2), with "Replace image";
       `merchantName` fills Account name only when that field is empty;
     - then Label and Account name.
   - **Bank transfer:** Bank, Account name, and Account number (`inputMode="numeric"`).
   - **E-wallet:** Provider radios (GCash, Maya), Account name, and Mobile number
     (`inputMode="tel"`, placeholder `0917 123 4567`).
3. **Save** runs `methodProblems`:
   - any problem focuses the first bad field, and nothing is saved (AC-F3.1);
   - otherwise it calls `onSave` with the method normalised by `parsePayMethod`, keeping its id, or
     `createId('pm')` for a new one.
4. **Cancel and Escape** discard.

Phone and desktop look the same: the shared dialog width. The QR preview is 200px, as `QrCode`
already is.

### 6.3 `MethodList` and `MethodDetails`

**`MethodList`:**
- props: `methods`, `onChange(methods)`, `addLabel` (default "Add payment method"), and
  `masked: boolean` (required, so each caller decides):
  - `true` in Profile (6.6) and the contact editor (6.7);
  - `false` in Finish's `PayDetailsDialog` (6.4).
- each method is one row:
  - `methodSummary(m, masked && !shown.has(m.id))`;
  - **when `masked`** (AC-M3 to AC-M5, AC-M8), a toggle per method, after the summary:
    - a non-QR method: visible text "Show" / "Hide", `aria-label={showLabel(m)}`,
      `aria-pressed={shown.has(m.id)}`; pressed, the summary shows the full number;
    - a QR method: visible text "Show QR" / "Hide QR", the same attributes; pressed, `QrCode` of
      `m.qr` shows under the row at `min(240px, 100%)`;
    - `shown` is local state (`Set<string>` of method ids), so it starts empty every time the
      dialog mounts, and nothing is stored (AC-M5);
  - Edit opens `MethodDialog` with the full values (AC-M6), whatever the toggle says;
  - the first carries a "Preferred" chip;
  - every other has "Make preferred", which moves it to the top and keeps the others' order;
  - Edit opens `MethodDialog`;
  - Remove takes it out at once (an unsaved form, so no confirm);
  - the buttons have `aria-label`s that name the method;
- none: "No payment details yet." with the Add button (AC-F3.7);
- 3 methods: the Add button is replaced by "You can save up to 3." (AC-F3.9).

**`MethodDetails`:**
- props:
  - `methods`;
  - `member` (for labels);
  - `preferredTag: boolean`;
  - `actions?: boolean`, which shows Copy and Save QR;
  - `masked?: boolean`, for Track C's friend rows. `HowToPayDialog` never passes it (AC-M7).
- read-only, used by `HowToPayDialog` and by Track C's friend rows;
- **when `masked`** (AC-M1 to AC-M5, AC-M8):
  - one per-person toggle above the blocks, shown when any method has a number: text "Show" /
    "Hide", `aria-label={`Show ${member}'s numbers`}`, `aria-pressed`; until pressed, numbers use
    `maskAccountNumber` / `maskMobile`;
  - each QR block shows its heading and account name, with the image replaced by a per-method
    toggle "Show QR" / "Hide QR" (`aria-label={showLabel(m)}`, `aria-pressed`);
  - the state is local, so it resets whenever the dialog closes and opens again;
- one block per method:
  - a heading: `GCash`, `Maya`, "Bank transfer" or `QR · {label}`;
  - "Preferred" on the first, when `preferredTag` and there are 2 or more;
  - the account name;
  - for a bank: the bank, then the number via `formatAccountNumber`;
  - for an e-wallet: `formatMobile`;
  - for a QR: `QrCode` at 240px (`min(240px, 100%)`);
- **Copy**, when `actions` (AC-F1.33, AC-F1.34):
  - `navigator.clipboard.writeText(copyText(m))`;
  - the button reads "Copied" for 2 seconds;
  - on failure, the number's element is selected with `getSelection().selectAllChildren` and
    "Couldn't copy. Select the number and copy it yourself." shows (`role="alert"`). This is the
    `InviteMembersDialog` copy pattern.
- **Save QR** uses `saveQrFile`.

**Toggle styling** (both components): `Button variant="ghost" size="sm"`; inside
`@media (max-width: 640px)` the toggles get `min-height: 44px` (AC-M8). Desktop keeps the small
button.

**`saveQrFile`** (add to `src/components/collection/saveQr.ts`):

```ts
/** Shares the PNG on a touch device that can, else downloads it. Never rejects; says what happened. */
export async function saveQrFile(text: string, title: string, fileName: string):
  Promise<'shared' | 'downloaded' | 'dismissed' | 'failed'>;
```

- built from `makeQrPng`, `canShareFile`, `navigator.share` and `downloadBlob`, exactly as
  `InviteMembersDialog.saveQr` does;
- `InviteMembersDialog` itself isn't changed;
- title `{label} · {accountName}`;
- file name `payQrFileName(member, label)`, which is `Hati-pay-${fileSafeName(`${member} ${label}`)}.png`;
- a `'failed'` result shows "Couldn't save the QR. Try again.".

### 6.4 Finish dialog (`FinishSessionDialog.tsx`)

**New props:** none. It reads:
- `useProfile().payMethods`;
- `useContacts()`, which loads on mount;
- the members and records it already has from `useAppData()`. Pass `records` in as a new prop from
  `CloseSessionButton`, which already has them.

**Order inside the form:**
1. the message;
2. the due-date picker;
3. **the "How to pay" block;**
4. the `MePicker`;
5. the actions.

**The block:**
- shown only when `receiversOf({ members, records })` is non-empty (AC-F1.1, AC-F1.2);
- heading "How to pay" (`h3`), then the help line (US-F1.1), verbatim.

**`me` for matching (AC-F1.4, A9):**
- `picking ? selected : match?.member ?? null`;
- `NOT_IN_SESSION` counts as null;
- it recomputes live as the picker changes.

**Resolution:**
- `resolvePayees({ receivers, me, own: profile.payMethods, friends: [], contacts })`;
- Track C replaces `friends: []` with `useFriends().friends`.

**Row state:** state `overrides: Record<member, Override>`, where

```ts
type Override =
  | { kind: 'choice'; index: number | null }   // an Ambiguous answer; null = "None of these"
  | { kind: 'edited'; methods: PayMethod[]; save: boolean; base: PayeeSource | null };
```

`base` is the source of the row as it was when Edit was tapped, so save-back knows where it came
from. An edited row stays edited when `me` changes. Any other row follows the live resolution
(AC-F1.4).

**Each row** is a `div` with:
- the member's name in bold;
- one state from the requirements' US-F1.1 table, with these exact strings:
  - Found summary: `methodSummary(first)`, plus ` +N more` when there are others;
  - sources: "From your Profile", "From {name} on Hati" ("From a friend on Hati" when the name is
    null), "From your saved contacts";
  - nickname: "Matched by nickname: {matched}";
  - Ambiguous: a fieldset with legend "Which one?":
    - one radio per candidate: `{name} · Friend on Hati` or `{name} · Saved contact`;
    - a last radio, "None of these";
    - nothing is preselected;
  - None: "No details. This person won't be listed." with an "Add details" button;
  - Edited: the summary and "Edited for this session". A friend-based edit says "Edited for this
    session only" and has no checkbox (AC-F1.16). Other edits show the checkbox
    "Save for next time", ticked (AC-F1.14);
- an Edit button on every row with methods.

An unedited Found row has no checkbox (AC-F1.15).

**Edit and Add details** open `PayDetailsDialog`:
- props: `member`, `methods`, `onSave(methods)`, `onCancel`;
- it is `ModalDialog` (not a form) with the title "Payment details for {member}", a `MethodList`
  with `masked={false}` (S24), and Cancel and Save buttons;
- it renders as a **sibling** of the Finish `ModalDialog`. `FinishSessionDialog` returns a fragment;
  the editor is outside the `<form>` (A2, AC-F1.12).
- Save sets the `edited` override with `save: true`. A friend-based row gets `save: false`, and its
  checkbox is hidden.
- Removing every method and saving makes the row None for this session, and nothing elsewhere is
  deleted (AC-F1.13, BR-MT6).

**Loading:**
- while `useContacts()` is loading, the block shows "Looking for saved details…" (`role="status"`)
  under the heading;
- the rows show what is already known (own details);
- a failed load counts as no contacts;
- Finish is never disabled by any of this (AC-F1.10, AC-F1.11, BR-PD5).

**Submit** (`onConfirm(me, remember, dueDate, payTo, saves)`):
1. `rows` are:
   - Found;
   - a chosen candidate;
   - an Edited row with methods.

   Ambiguous rows left unanswered, None rows, and edited rows with no methods are left out
   (AC-F1.11).
2. `payTo = payToFor(rows.map(r => ({ member: r.member, methods: r.methods })), receivers)`.
3. `saves = saveTargets(rows, me, contacts)`.

**Layout:**
- desktop: each row is a 3-column grid, `minmax(6rem, 9rem) 1fr auto`, for name, details and
  action;
- phone: two columns, `1fr auto`, with the name spanning the first line, so the rows stack name
  over details;
- long names wrap with `overflow-wrap: anywhere`;
- the dialog body scrolls inside the existing dialog: add `max-height: calc(100dvh - 2rem);
  overflow-y: auto` to the Finish dialog's form only, in its module. The actions stay reachable at
  the bottom.

### 6.5 `CloseSessionButton.tsx` and finishing

`onConfirm` receives `payTo` and `saves`.
- Call `closeSession(me, dueDate, payTo, resolve)`. The store sets `payTo` on the finishing copy, as
  it sets `dueDate`, so the PUT carries it. A session finished with none gets `payTo: null`.
- Call `onClosed(closeSaved, dueDate, payTo)`. `App.startFinishSoa` passes it to `downloadSoa`,
  which reads it **from the dialog**, not the store (the pre-close copy trap).
- Then:

  ```ts
  void closeSaved.then(async (saved) => {
    if (!saved || (saves.profile === null && saves.contacts.length === 0)) return;
    const results = await Promise.all([
      saves.profile === null ? true : profile.savePayMethods(saves.profile),
      saves.contacts.length === 0 ? true : contacts.save(saves.contacts).then((r) => r.ok),
    ]);
    if (results.includes(false)) profile.reportSaveError("Couldn't save details for next time.");
  });
  ```

  - Nothing is saved for next time unless the finishing save succeeded (BR-MT7).
  - A failure never touches the session or the SOA (AC-F1.21).
  - `reportSaveError` sets `ProfileContext.saveError`. Collection's pinned strip, where Finish
    lands, already shows it with Dismiss (S6).

`AppDataContext.closeSession` and `SessionsStoreContext.closeSession` gain the `payTo:
PayTo | null` parameter before `onSettled`. `SessionWorkspace`'s `onClosed` type follows.

### 6.6 Profile: Payment details (`ProfileDialog.tsx`)

**Layout:** a new `section` below "Other names you go by":
- heading "Payment details";
- the help line (US-F3.2), verbatim;
- `MethodList masked` over local state `methods`, which starts from `profile.payMethods`. Numbers
  are masked, each method has its Show toggle, and Edit shows the full values (AC-M1 to AC-M6).

**Save** (AC-F3.10):
1. Run the existing names save first.
2. If it succeeded and `JSON.stringify(methods) !== JSON.stringify(profile.payMethods)`, run
   `profile.savePayMethods(methods)`.
3. Then:
   - the names save fails: the existing message;
   - the methods save fails: the dialog stays open with "Couldn't save your payment details. Try
     again." (`role="alert"`);
   - both succeed: the dialog closes.

Cancel discards both.

**`ProfileContext` additions:**
- `payMethods: PayMethod[]`, from GET; `[]` when absent;
- `savePayMethods(methods): Promise<boolean>`, through the same `patch` queue;
- `reportSaveError(message)`, which sets `saveError`.

**`patch` change:** it sets `displayName` and `nicknames` only when the response has those keys, and
`payMethods` only when the response has that key. Today a `{ payMethods }` response would wipe the
name.

**Practice:** `PRACTICE_PROFILE` gains `payMethods: []`, `savePayMethods: async () => true` and
`reportSaveError: () => {}`.

### 6.7 Saved contacts (`ContactsSection.tsx`, mounted by Track C)

Props: none. It uses `useContacts()`.

- **Layout:**
  - heading "Saved contacts" (`h3`);
  - "Add contact" button;
  - the list, alphabetical by `compareNames(name)`.
- **Each contact** (AC-F3.13):
  - its name;
  - "Also goes by {joinNames(nicknames)}" when it has nicknames;
  - `methodSummary(preferred, !shown)` of the preferred method, or "No payment details yet.";
  - when the preferred method has a number, a per-contact toggle "Show" / "Hide",
    `aria-label="Show {name}'s numbers"`, `aria-pressed`; when it is a QR, "Show QR" / "Hide QR"
    (`aria-label="Show {name}'s QR"`) reveals `QrCode` under the row at `min(240px, 100%)`. Local
    state per row, so all are masked again when the Friends dialog reopens (AC-M1 to AC-M5, AC-M8);
  - Edit and Delete (`aria-label` "Edit {name}" and "Delete {name}").
- **Empty:** the AC-F3.12 text, verbatim, and the Add button.
- **Loading:** "Loading your saved contacts…".
- **Error:** "Couldn't load your saved contacts." with "Try again". It loads on its own, apart from
  Friends (AC-F4.5).
- **`ContactEditorDialog`** (AC-F3.14):
  - `ModalDialog` with a `<form>`;
  - Name (required): `normaliseProfileName` must keep it, else "Add a name.";
  - Other names: copy the "Add a name" and remove pattern from `ProfileForm`, up to
    `NICKNAMES_MAX`;
  - `MethodList masked` (AC-M4, AC-M6);
  - Save calls `contacts.save([contact])`:
    - `name_taken`: "You already have a contact named {name}." under Name (AC-F3.15);
    - `too_many_contacts`: "You can save up to 200 contacts." (AC-F3.16);
    - anything else: "Couldn't save the contact. Try again.".
- **Delete:** `ConfirmDialog` (destructive) as a sibling:
  - title "Delete {name}?";
  - message: AC-F3.17's text, verbatim;
  - Cancel and Delete;
  - a failure shows "Couldn't delete {name}. Try again." under the row.

**`useContacts()`:**
- returns `{ status: 'loading' | 'ready' | 'error'; contacts; reload; save(list): Promise<{ ok:
  true } | { ok: false; code?: string }>; remove(id): Promise<boolean> }`;
- it isn't optimistic: `contacts` is replaced from the PUT's 200 body, and a removal takes the
  contact off once the 204 comes back;
- every request uses `authorisedFetch` with `withDeadline(WRITE_TIMEOUT_MS)`.

### 6.8 "How to pay" on a Collection line

**`CollectionCard`:**
- passes `title` and `payMethods={methodsFor(line.creditor)}` to each `LineRow`;
- `methodsFor = (m) => session.payTo?.find((e) => e.member === m)?.methods ?? []`.

**`LineRow`:** after the two existing action buttons, in both the `claiming` branch and the
organizer branch, and only when `!owedToYou && payMethods.length > 0`, add:

```tsx
<Button size="sm" variant="ghost" className="link-action"
  aria-label={`How to pay ${other}`} onClick={() => setHowTo(true)}>How to pay</Button>
```

- It sits inside the existing `!paidUp && !inHistory` actions, so it is hidden on a paid line, on a
  line fully waiting on a claim, and in History (AC-F1.29 to AC-F1.32, AC-F1.31a, BR-PD8).
- It comes last, so "the first button of the actions opened the form" still holds.
- On phone the actions row already wraps, so the link may drop under the buttons (requirements,
  section 10).

**`HowToPayDialog`** (`src/components/collection/HowToPayDialog.tsx`, AC-F1.33): `ModalDialog`
titled "How to pay {creditor}", rendered as a sibling inside `LineRow`'s fragment, with:
1. "You still owe {creditor} {formatCents(openCents)}.";
2. `MethodDetails` with `preferredTag` and `actions`;
3. the note: "These are the details from when “{title}” was finished. If anything looks wrong,
   check with {creditor} before you pay.";
4. one primary button, Close. Escape also closes it.

Its width is the shared dialog width; on phone, `MethodDetails` QR blocks are capped at
`min(240px, 100%)`.

**`collection-you-owe` target:** in `CollectionCard`, change line 497 to

```tsx
data-tour={group.direction === 'owedToYou' ? 'collection-owed' : 'collection-you-owe'}
```

`collection-owed` stays on the same element and keeps its name. The You owe group is the container,
so the repeated-element rule holds.

### 6.9 The SOA (`src/pdf/`)

**`SoaProps`** gain `payTo?: PayTo | null`. `downloadSoa` takes it and passes it through. The three
callers pass it:
- `App.startFinishSoa` passes the dialog's;
- `ExportSoaButton`, from `CollectionCard` and `HistoryDetailPage`, passes `session.payTo ?? null`,
  through a new `payTo` prop. That covers the joined member's download, since it is the Collection
  card.

**In `SoaDocument`,** directly after `<NetBalancesSection>` on page 1:

```tsx
{payTo && payTo.length > 0 && <HowToPaySection payTo={payTo} />}
```

With none, page 1 renders exactly as in 0.13.3 (AC-F1.26).

**`HowToPaySection`:**
- **Heading and intro:** `styles.sectionTitle` "How to pay", then the intro (A15): "Pay each person
  you owe using their details below. The Final Settlement above says who and how much."
- **Receiver blocks:**
  - one `View wrap={false}` per receiver, so a receiver never splits (AC-F1.27);
  - the heading, the intro and the **first** receiver's block sit in one `View wrap={false}`, so the
    heading is never left alone at a page foot;
  - page 1 flows onto further pages of the same `<Page>`, with the fixed footer repeating;
  - the Transaction Breakdown stays its own `<Page>` after them.
- **Inside a block:**
  - the member's name (`payName`: 11pt, bold, accent);
  - one row per method:
    - a QR method: the QR on the left, as `Svg` 110×110pt of `qrPath(encodeQr(m.qr))` with a
      quiet zone of 4 (viewBox `matrix.length + 8`); the text on the right;
    - other methods: text only;
  - the text:
    - the method's heading (`payMethodLabel`: 9pt bold), "Bank transfer", `GCash`, `Maya` or
      `QR · {label}`;
    - a "Preferred" tag (`payPreferred`: 7pt, accent on `accentBg`) on the first method, only when
      there are 2 or more (AC-F1.23);
    - then the account name;
    - the bank;
    - the number in DM Mono: `formatAccountNumber` (AC-F1.25) or `formatMobile`;
  - methods in saved order.
- **Styles:** add `payBlock` (border `palette.border`, radius 4, padding 10, marginBottom 8),
  `payName`, `payMethod` (row, marginTop 6), `payMethodLabel`, `payPreferred`, `payDetail` (9pt,
  `text2`) and `payNumber` (DM Mono 9.5pt) to `styles.ts`.
- Long names and bank names wrap: pass each through `breakLongWords(text, 40)`.
- No amounts are printed (requirements, section 11).

## 7. Onboarding tour impact

- **New target:** `collection-you-owe` on the You owe group container (section 6.8).
  - Nothing existing moves, is renamed or is duplicated. `collection-owed` stays on the same element
    under the same condition.
  - Track C adds the guide step that uses it.
- **`targets.test.ts`:** the expression above isn't the `? 'x' : undefined` form `CONDITIONAL_TARGET`
  recognises, so this track adds a second pattern. Use it in `declaredTargets()` and in
  `declarations()`, so each value counts once:

  ```ts
  /** A target chosen between two instances of a repeated element, e.g. the two Collection groups. */
  const BRANCH_TARGETS = /data-tour=\{[^{}]*\?\s*'([a-z-]+)'\s*:\s*'([a-z-]+)'\s*\}/g;
  ```

  Then run `steps.test.ts`, `targets.test.ts` and `guides/guides.test.ts`. All three must pass:
  `collection-owed` is still declared exactly once.
- No step is added in this track. The first-run tour targets only data-free elements, and none of
  this is on its path.

## 8. Test plan

Vitest files and what they prove. Write each new test first where practical.

| AC / rule | Test |
|---|---|
| AC-F3.4, AC-F3.5, BR-SD3 field rules | `src/lib/payMethods.test.ts` **(new)**: `normaliseMobile` (the 4 forms, `+639…`, junk), `normaliseAccountNumber` (3 and 35 digits refused, dashes and spaces stripped, letters refused), `formatMobile`, `formatAccountNumber`, `methodProblems` messages verbatim, 30, 60 and 80 boundaries in code points |
| QR Ph rule (owner answer 1), AC-F3.3 | same file: CRC vector `123456789` → `29B1`; the section 5.1 payload passes; one changed CRC digit, a missing `000201`, a broken length, a trailing byte after `6304xxxx`, a non-ASCII character, a Hati invite URL and 513 characters are each refused with the right key; `merchantName` gives "JUAN DELA CRUZ" |
| `parsePayMethod(s)`, `parsePayTo` leniency | same file |
| AC-F1.1, AC-F1.1a, AC-F1.2, BR-PD1 | `src/lib/payees.test.ts` **(new)**: `receiversOf` on the Beach trip (Ana, Dino), on AC-F1.1a's draft (Ben, Carla, not Ana), and on one member, no records, and exact shares (`[]`) |
| AC-F1.3 to AC-F1.10, BR-MT1 to BR-MT5 | same file, `resolvePayees`: own on `me`; `me` moved (AC-F1.4); own with no methods falls through; friend beats contact (AC-F1.7); nickname via (AC-F1.8); two friends tie (ambiguous); a name hit beats a nickname hit at one level; a source with no methods is skipped; accent and case folding |
| AC-F1.14 to AC-F1.20, N2, S7 | same file, `saveTargets`: own → profile; matched contact → same id with its name and nicknames kept; friend → nothing; None → existing same-name contact updated, else a new `ct_`; unticked → nothing; empty methods → nothing |
| BR-PD6, AC-F1.36, AC-F1.36a | same file, `payToFor`: drops non-receivers, keeps Ben with a negative net, drops bad methods, sorts, null when empty; and `src/lib/apiValidation.test.ts`: `finishPayTo` over the same fixtures |
| AC-F1.36, AC-F1.36a (handler), BR-PD3 | `src/lib/sessionSaveApi.test.ts`: the finishing PUT writes `pay_to` with only receivers; a draft save writes null; a save to a finished session's statement never mentions `pay_to` |
| AC-F1.22, AC-F1.38, BR-PD7 | `src/lib/loadSessions.test.ts`: `pay_to` is selected in both queries, sent as `payTo` (null when absent), and is in a participant's view |
| AC-F1.37 | `src/lib/invitesApi.test.ts`: a preview body has no `payTo` and its statements never select `pay_to` |
| AC-F3.7 to AC-F3.10 (API), AC-F3.18 | `src/lib/userApi.test.ts` **(new**, faked DB as `participantsApi.test.ts`): GET returns `payMethods`; PATCH `{ payMethods }` stores normalised; mixed keys 400; 4 methods 400 `invalid_method`; bad QR 400 `invalid_qr`; the names branch unchanged |
| AC-F3.12 to AC-F3.18 (API) | `src/lib/contactsApi.test.ts` **(new)**: every statement has `user_id`; another account's id 404; 23505 → 409 `name_taken`; 201 contacts → 409; DELETE 204 either way; 401 without a user |
| `parseSession` | `src/lib/storage.test.ts`: keeps a valid `payTo`, drops a malformed one, absent when none |
| QR v18 | `src/lib/qr.test.ts`: capacity array to 560; `encodeQr('a'.repeat(560))` is 89 wide and 561 throws; `versionWord(11..18)`; the golden matrices, including the new entries; `encodeQr` of the section 5.1 payload matches its golden |
| AC-F1.22 to AC-F1.27, AC-F1.28a | `src/pdf/SoaDocument.test.ts`: no `payTo` → no "How to pay" text and page 1's tree equal to today's; with `payTo` the section follows Net Balances; receivers in order; "Preferred" only with 2 or more; bank in fours, mobile spaced; a QR `Path` equal to `qrPath(encodeQr(text))`; each receiver block has `wrap={false}`; the heading's wrapper holds the first receiver |
| Tour targets | `targets.test.ts`, `steps.test.ts`, `guides/guides.test.ts` pass |
| Practice never saves | `guides/guides.test.ts` "practice isolation" is unchanged and passes |
| AC-M1, AC-M2, AC-M3 (helpers) | `src/lib/payMethods.test.ts`: `maskAccountNumber` on 12, 10, 5 and 4 digits; `maskMobile`; `methodSummary(m, true)` for each type keeps provider, bank and label; `showLabel` per type |
| AC-M3, AC-M4, AC-M8 (first render) | `src/components/payments/MethodList.test.ts` **(new**, `renderToStaticMarkup`): with `masked`, no full number appears, every toggle has its `aria-label` and `aria-pressed="false"`, and a QR method shows its label and no QR `svg`; with `masked={false}`, full numbers and no toggles |
| AC-M7 | `src/components/payments/MethodDetails.test.ts` **(new**, static): without `masked`, full numbers and the QR; with `masked`, `•` and a "Show {member}'s numbers" toggle |

**Checks for the ui-ux-tester** (phone 375px and desktop), with `npm run dev:full` and
two `+clerk_test` accounts:

| AC | Check |
|---|---|
| AC-F1.1 to AC-F1.13 | Finish dialog row states; changing "Which one are you?" moves own details; Edit and Add details over Finish; Escape in the editor closes only the editor |
| AC-F1.14 to AC-F1.21 | Save for next time: Profile and the contact updated afterwards; unticked saves nothing; a forced failure (offline after Finish) shows the strip text on Collection |
| AC-F1.22 to AC-F1.28a | SOA from Finish, History, Collection card and the joined member's card, all equal; 4 receivers with QRs flow to page 2 with no split receiver; **owner's real-phone scan of a redrawn QR Ph** (AC-F1.24) |
| AC-F1.29 to AC-F1.35 | The link on the joined debtor's and the organizer's You owe lines; absent on paid, waiting, Owed to you and History lines; Copy and Copied; the forced copy failure selects the number; Save QR shares on the phone and downloads on desktop |
| AC-F3.1 to AC-F3.11 | Method editor messages; upload a Hati invite QR → "This isn't a payment QR…"; upload a real bank QR → preview and the name prefilled; Profile Make preferred, Remove, the 3 cap |
| AC-F3.12 to AC-F3.17 | Saved contacts, once Track C mounts it |
| AC-M1 to AC-M8 | Profile and the contact editor show masked numbers; Show and Show QR reveal and hide; closing and reopening masks again; Edit shows full values; Saved contacts' per-contact Show; How to pay and the SOA still show everything; toggles 44px tall at 375px; VoiceOver reads the label and pressed state |
| Section 10 edge cases | 10+ receivers scroll in Finish with the button reachable; 320px phone with long names |

Test rows on Neon `main` are deleted afterwards by exact id: the tester's own sessions and contacts,
and the `pay_methods` of the test accounts.

## 9. Documentation impact

For the documentation-engineer:
- **API reference:**
  - `PATCH /api/user { payMethods }`;
  - `GET /api/user` `payMethods`;
  - `/api/contacts`;
  - the finishing PUT's `payTo`.
- **Data model:** the `pay_to` snapshot rule.
- **User docs:** how-to topics for adding payment details, "How to pay" on the SOA and in
  Collection, and saved contacts.
- **Masking** (owner answer 3): where numbers are masked and where they aren't, and that it is
  display only, not a privacy control.
- **The QR encoder's range** (versions 1 to 18) and the regenerated fixtures procedure (this spec,
  section 5.3).
- `docs/mobile-breakpoints.md`: the Finish rows' phone stacking.

## 10. Tasks (in order)

1. **Lib:** `payMethods.ts` and its tests (section 5.1).
   - Verify: `npm test -- payMethods`.
2. **Lib:** `payees.ts` and its tests (section 5.2), with `friends` always `[]` in callers.
3. **QR:** extend `qr.ts`, regenerate the fixtures (section 5.3), and extend `qr.test.ts`.
   - Verify: the existing goldens are unchanged.
4. **Parse:** `storage.ts` `payTo`.
   - Verify: `storage.test.ts`.
5. **API:**
   - `_validate.ts` appends;
   - `api/user.ts`;
   - `api/sessions/[id].ts`;
   - `api/_shared.ts`;
   - the new `api/contacts.ts`;
   - their tests.
   - Verify: `npm test`, and `apiImports.test.ts` passes, so every relative import has `.js`.
6. **Client state:**
   - `ProfileContext` (with the `patch` fix);
   - `useContacts`;
   - `closeSession(…, payTo)` through both contexts and `SessionWorkspace`'s `onClosed` type.
7. **Shared UI:**
   - the `ModalDialog` `stopPropagation`;
   - `MethodDialog`, `MethodList`, `MethodDetails` and `PayDetailsDialog`;
   - `saveQrFile`;
   - `payQrFileName`.
8. **Profile:** Payment details.
9. **Finish:** the block, `CloseSessionButton` and the `App.tsx` finish wiring.
10. **Collection:** `CollectionCard`, `LineRow`, `HowToPayDialog` and the `collection-you-owe`
    target, with the `targets.test.ts` change.
    - Verify: the three tour tests.
11. **SOA:** `HowToPaySection`, `SoaDocument`, `downloadSoa`, `ExportSoaButton` and
    `HistoryDetailPage`, with the PDF tests.
    - Verify: `npx tsx scripts/render-soa-check.tsx` renders.
12. **`ContactsSection` and `ContactEditorDialog`.** No mount: Track C mounts them.
13. **Final checks:** `npm run lint`, `npx tsc -b`, `npm test` and `npm run build`, with the real
    results. Then the local URL (port 3000) and the branch for the owner's check.

## 11. Risks and effort

| Risk | Guard |
|---|---|
| **A redrawn QR doesn't scan in a bank app.** | CRC-validated ASCII round trip; golden v11 and v18 matrices against segno and `qrcode`; 110pt print; the owner's real-phone check is the acceptance test |
| **The fixtures regenerate differently.** | Existing entries must be byte-identical; stop and report otherwise |
| **The Finish SOA differs from the stored snapshot.** | One `payToFor` on both sides; the SOA job takes `payTo` from the dialog, never the store |
| **Nested dialogs close or submit the outer one.** | `stopPropagation` on cancel and submit; the portal; the tester checks Escape in each nesting |
| **A finished-session save could overwrite `pay_to`.** | The finished path never names the column; a test asserts it |
| **The PDF font can't draw a character in an account name** (non-Latin script). | Rare for bank names (capital Latin). It prints blank as other text does today; noted for the reviewer, not handled |
| **More data per session in the 15-second check.** | Up to about 2KB per receiver, accepted by the architect |

Size: **large**. This is the biggest track: encoder, PDF, three dialogs, a new API.

## 12. Release impact

Part of **0.14.0**, a MINOR bump (new features). It is applied once by the devops-engineer at the
uat ship. This track doesn't touch `package.json`.

## 13. Decisions for the user

None for this track. Its assumptions are S4, S6, S7, S12 to S16 and S24 in the report.

S24: the Finish dialog isn't one of the masked lists, so its rows and its "Payment details for
{member}" editor show full numbers. It is where the organizer checks what the SOA will print in
full.
