import { Fragment, useId, useMemo, useState } from 'react';
import { Button } from '../shared/Button';
import { ModalDialog } from '../shared/ModalDialog';
import { DueDatePicker } from '../collection/DueDatePicker';
import { MePicker } from '../collection/MePicker';
import { PayDetailsDialog } from '../payments/PayDetailsDialog';
import { useProfile } from '../../context/ProfileContext';
import { useContacts } from '../../hooks/useContacts';
import { useFriends } from '../../hooks/useFriends';
import {
  NOT_IN_SESSION,
  matchMember,
  nicknamePrompt,
  rememberOffer,
  type RememberOffer,
} from '../../lib/collection';
import { NO_DUE_CHOICE, dueChoiceDate, dueDateProblem } from '../../lib/dueDate';
import { todayIso } from '../../lib/format';
import { methodSummary } from '../../lib/payMethods';
import {
  payToFor,
  receiversOf,
  resolvePayees,
  saveTargets,
  type PayeeCandidate,
  type PayeeResolution,
  type PayeeSource,
  type SaveRow,
} from '../../lib/payees';
import type { Contact, PayMethod, PayTo, PurchaseRecord } from '../../types';
import confirmStyles from '../shared/ConfirmDialog.module.css';
import styles from './FinishSessionDialog.module.css';

/** What the organizer did to one receiver's row: answered an ambiguity, or edited the details. */
type Override =
  | { kind: 'choice'; index: number | null }
  | { kind: 'edited'; methods: PayMethod[]; save: boolean; base: PayeeSource | null };

/** What Finish passes on for details to save for next time. */
export type FinishSaves = { profile: PayMethod[] | null; contacts: Contact[] };

type Props = {
  members: string[];
  /** The session's records, with the members, give the receivers of the Final Settlement. */
  records: PurchaseRecord[];
  /** Whether the session has a settlement line, so a due date means something (A10). */
  offerDueDate: boolean;
  onCancel: () => void;
  /**
   * `me` is the pick to store, or null for none; `remember` is the offer to act
   * on, or null: wherever the checkbox wasn't shown or was unticked. `dueDate`
   * is the day chosen to be paid by, or null for none.
   */
  onConfirm: (
    me: string | null,
    remember: RememberOffer | null,
    dueDate: string | null,
    payTo: PayTo | null,
    saves: FinishSaves,
  ) => void;
};

const sourceText = (source: PayeeSource): string =>
  source.kind === 'own'
    ? 'From your Profile'
    : source.kind === 'friend'
      ? source.name === null
        ? 'From a friend on Hati'
        : `From ${source.name} on Hati`
      : 'From your saved contacts';

const candidateText = (c: PayeeCandidate): string =>
  c.source.kind === 'friend'
    ? `${c.source.name ?? 'A friend'} · Friend on Hati`
    : c.source.kind === 'contact'
      ? `${c.source.name} · Saved contact`
      : 'Your Profile';

/** A receiver's row as it stands: the live resolution with the organizer's override applied. */
type RowView =
  | { kind: 'found'; candidate: PayeeCandidate }
  /** `choice` is the candidate picked, null for "None of these", undefined for no answer yet. */
  | { kind: 'ambiguous'; candidates: PayeeCandidate[]; choice: number | null | undefined }
  | { kind: 'none' }
  | { kind: 'edited'; methods: PayMethod[]; save: boolean; base: PayeeSource | null };

function viewOf(resolution: PayeeResolution, override: Override | undefined): RowView {
  if (override?.kind === 'edited') return override;
  if (resolution.kind === 'found') return { kind: 'found', candidate: resolution.candidate };
  if (resolution.kind === 'ambiguous') {
    const choice =
      override?.kind === 'choice' &&
      (override.index === null || resolution.candidates[override.index] !== undefined)
        ? override.index
        : undefined;
    return { kind: 'ambiguous', candidates: resolution.candidates, choice };
  }
  return { kind: 'none' };
}

/** The candidate whose details a row shows: the found one, or the one chosen from several. */
const candidateOf = (view: RowView): PayeeCandidate | null =>
  view.kind === 'found'
    ? view.candidate
    : view.kind === 'ambiguous' && typeof view.choice === 'number'
      ? view.candidates[view.choice]
      : null;

const methodsOfView = (view: RowView): PayMethod[] =>
  view.kind === 'edited' ? view.methods : (candidateOf(view)?.methods ?? []);

/** Where a row's details came from when it was last shown, which save for next time needs. */
const sourceOfView = (view: RowView): PayeeSource | null =>
  view.kind === 'edited' ? view.base : (candidateOf(view)?.source ?? null);

const summaryOf = (methods: PayMethod[]): string =>
  `${methodSummary(methods[0])}${methods.length > 1 ? ` +${methods.length - 1} more` : ''}`;

/**
 * Finishing locks the numbers and starts collecting, so it is where Hati asks
 * who the user is in the session. Asking never blocks finishing (BR-6): a
 * profile-name match finishes without asking; otherwise the picker asks,
 * preselecting a nickname match, and the choice can be left for later, when the
 * session waits in Needs setup.
 */
export function FinishSessionDialog({
  members,
  records,
  offerDueDate,
  onCancel,
  onConfirm,
}: Props) {
  const profile = useProfile();
  const contacts = useContacts();
  const friends = useFriends();
  const match = profile.status === 'ready' ? matchMember(members, profile) : null;
  // Null means untouched. A nickname match is preselected for the user to
  // confirm, since a friend can share the nickname.
  const [value, setValue] = useState<string | null>(null);
  const [remember, setRemember] = useState(true);
  const suggested = match?.via === 'nickname' ? match.member : null;
  const selected = value ?? suggested;
  // A choice made here stands, even if the profile loads a match afterwards.
  const picking = value !== null || match?.via !== 'profile';
  // Fixed when the dialog opens, so the quick picks and the range agree for as long as it is open.
  const [today] = useState(todayIso);
  const [due, setDue] = useState(NO_DUE_CHOICE);
  const dueId = useId();
  const dueDate = offerDueDate ? dueChoiceDate(due) : null;
  const dueProblem = dueDate === null ? null : dueDateProblem(dueDate, today);

  // Who is owed on a Final Settlement line, and the details Hati found for each (F1). The
  // organizer's own member follows the picker live, so own details move with it (AC-F1.4).
  const receivers = useMemo(() => receiversOf({ members, records }), [members, records]);
  const me = picking ? (selected === NOT_IN_SESSION ? null : selected) : (match?.member ?? null);
  const resolutions = useMemo(
    () =>
      resolvePayees({
        receivers,
        me,
        own: profile.payMethods,
        friends: friends.friends,
        contacts: contacts.contacts,
      }),
    [receivers, me, profile.payMethods, friends.friends, contacts.contacts],
  );
  const [overrides, setOverrides] = useState<Record<string, Override>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const payId = useId();
  const views = receivers.map((member) => ({
    member,
    view: viewOf(resolutions[member], overrides[member]),
  }));

  const edit = (member: string, methods: PayMethod[]) => {
    const current = views.find((v) => v.member === member)!.view;
    const base = sourceOfView(current);
    setOverrides((o) => ({
      ...o,
      [member]: { kind: 'edited', methods, save: base?.kind !== 'friend', base },
    }));
    setEditing(null);
  };

  const confirm = (storedMe: string | null, remember: RememberOffer | null) => {
    // Found, chosen and edited rows with methods are printed. An ambiguous row left unanswered, a
    // None row and an edit that removed everything are left out, and never block Finish (AC-F1.11).
    const printed = views.filter((v) => methodsOfView(v.view).length > 0);
    const payTo = payToFor(
      printed.map((v) => ({ member: v.member, methods: methodsOfView(v.view) })),
      receivers,
    );
    const rows: SaveRow[] = views.map((v) => ({
      member: v.member,
      methods: methodsOfView(v.view),
      edited: v.view.kind === 'edited',
      save: v.view.kind === 'edited' && v.view.save,
      source: sourceOfView(v.view),
    }));
    onConfirm(storedMe, remember, dueDate, payTo, saveTargets(rows, me, contacts.contacts));
  };

  return (
    <Fragment>
      <ModalDialog labelledBy="finish-title" onCancel={onCancel}>
        <form
          className={`${confirmStyles.body} ${styles.form}`}
          onSubmit={(e) => {
            e.preventDefault();
            if (dueProblem !== null) return;
            // A profile-name match stores no pick, so the session follows the
            // profile name from then on (A1). An open picker stores what it
            // holds, which counts as confirming a preselected nickname.
            if (picking) {
              confirm(selected, remember ? rememberOffer(profile, selected) : null);
            } else {
              confirm(null, null);
            }
          }}
        >
          <h2 id="finish-title" className={confirmStyles.title}>
            Finish Session and Download SOA?
          </h2>
          <p className={confirmStyles.message}>
            The numbers become final and can no longer be edited. The SOA downloads with an invite
            QR members can scan to track what they owe. You can track who has paid in Collection,
            and the session is filed in History.
          </p>
          {offerDueDate && (
            <div className={styles.due}>
              <DueDatePicker
                choice={due}
                onChange={setDue}
                today={today}
                labelId={dueId}
                label="Payment due (optional)"
              />
            </div>
          )}
          {receivers.length > 0 && (
            <section className={styles.pay} aria-labelledby={`${payId}-heading`}>
              <h3 id={`${payId}-heading`} className={styles.payHeading}>
                How to pay
              </h3>
              <p className={styles.payHelp}>
                Printed on the SOA under Net Balances, so members know how to pay the people they
                owe.
              </p>
              {(contacts.status === 'loading' || friends.status === 'loading') && (
                <p role="status" className={styles.payHelp}>
                  Looking for saved details…
                </p>
              )}
              {views.map(({ member, view }) => (
                <PayRow
                  key={member}
                  member={member}
                  view={view}
                  groupName={`${payId}-${member}`}
                  onChoose={(index) =>
                    setOverrides((o) => ({ ...o, [member]: { kind: 'choice', index } }))
                  }
                  onEdit={() => setEditing(member)}
                  onSaveChange={(save) =>
                    setOverrides((o) => {
                      const cur = o[member];
                      return cur?.kind === 'edited' ? { ...o, [member]: { ...cur, save } } : o;
                    })
                  }
                />
              ))}
            </section>
          )}
          {picking && (
            <div className={styles.picker}>
              <MePicker
                legend={
                  suggested !== null && selected === suggested
                    ? nicknamePrompt(suggested)
                    : 'Which one are you?'
                }
                members={members}
                value={selected}
                onChange={setValue}
                remember={remember}
                onRememberChange={setRemember}
              />
            </div>
          )}
          <div className={confirmStyles.actions}>
            <Button onClick={onCancel}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={dueProblem !== null}>
              Finish & Download SOA
            </Button>
          </div>
        </form>
      </ModalDialog>
      {editing !== null && (
        <PayDetailsDialog
          member={editing}
          methods={methodsOfView(views.find((v) => v.member === editing)!.view)}
          onSave={(methods) => edit(editing, methods)}
          onCancel={() => setEditing(null)}
        />
      )}
    </Fragment>
  );
}

function PayRow({
  member,
  view,
  groupName,
  onChoose,
  onEdit,
  onSaveChange,
}: {
  member: string;
  view: RowView;
  groupName: string;
  onChoose: (index: number | null) => void;
  onEdit: () => void;
  onSaveChange: (save: boolean) => void;
}) {
  const methods = methodsOfView(view);
  const candidate = candidateOf(view);
  const hasMethods = methods.length > 0;
  // A row with nothing to print: no match, "None of these", or an edit that removed everything.
  const empty = !hasMethods && (view.kind !== 'ambiguous' || view.choice === null);
  return (
    <div className={styles.row}>
      <span className={styles.rowName}>{member}</span>
      <div className={styles.rowBody}>
        {view.kind === 'ambiguous' && (
          <fieldset className={styles.which}>
            <legend className={styles.meta}>Which one?</legend>
            {view.candidates.map((c, i) => (
              <label key={i} className={styles.check}>
                <input
                  type="radio"
                  name={groupName}
                  checked={view.choice === i}
                  onChange={() => onChoose(i)}
                />
                <span>{candidateText(c)}</span>
              </label>
            ))}
            <label className={styles.check}>
              <input
                type="radio"
                name={groupName}
                checked={view.choice === null}
                onChange={() => onChoose(null)}
              />
              <span>None of these</span>
            </label>
          </fieldset>
        )}
        {hasMethods && <span className={styles.summary}>{summaryOf(methods)}</span>}
        {candidate !== null && (
          <span className={styles.meta}>
            {sourceText(candidate.source)}
            {candidate.via === 'nickname' && ` · Matched by nickname: ${candidate.matched}`}
          </span>
        )}
        {view.kind === 'edited' && hasMethods && (
          <>
            <span className={styles.meta}>
              {view.base?.kind === 'friend'
                ? 'Edited for this session only'
                : 'Edited for this session'}
            </span>
            {view.base?.kind !== 'friend' && (
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={view.save}
                  onChange={(e) => onSaveChange(e.target.checked)}
                />
                <span>Save for next time</span>
              </label>
            )}
          </>
        )}
        {empty && (
          <span className={styles.meta}>No details. This person won&apos;t be listed.</span>
        )}
      </div>
      {hasMethods && (
        <Button
          size="sm"
          variant="ghost"
          className="link-action"
          aria-label={`Edit details for ${member}`}
          onClick={onEdit}
        >
          Edit
        </Button>
      )}
      {empty && (
        <Button
          size="sm"
          variant="ghost"
          className="link-action"
          aria-label={`Add details for ${member}`}
          onClick={onEdit}
        >
          Add details
        </Button>
      )}
    </div>
  );
}
