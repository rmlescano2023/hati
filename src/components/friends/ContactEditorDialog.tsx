import { useId, useState } from 'react';
import { Button } from '../shared/Button';
import { CloseIcon } from '../shared/icons';
import { ModalDialog } from '../shared/ModalDialog';
import { MethodList } from '../payments/MethodList';
import type { ContactsSave } from '../../hooks/useContacts';
import { isKnownName } from '../../lib/collection';
import { sortNames } from '../../lib/format';
import { createId } from '../../lib/id';
import { NICKNAMES_MAX, PROFILE_NAME_MAX, normaliseProfileName } from '../../lib/profileName';
import type { Contact } from '../../types';
import confirmStyles from '../shared/ConfirmDialog.module.css';
import styles from './ContactEditorDialog.module.css';

type Props = {
  /** The contact being edited, or null to add one. */
  contact: Contact | null;
  /** Saves one contact; resolves with the server's answer. */
  save: (list: Contact[]) => Promise<ContactsSave>;
  onClose: () => void;
};

/**
 * Adds or edits a saved contact: a name (tidied as a profile name is), other names, and up to 3
 * payment methods. Numbers are masked in its list and shown in full in the method editor (AC-M4,
 * AC-M6). Nothing is stored until Save, and the server decides whether the name is taken.
 */
export function ContactEditorDialog({ contact, save, onClose }: Props) {
  const [name, setName] = useState(contact?.name ?? '');
  const [others, setOthers] = useState(contact?.nicknames ?? []);
  const [methods, setMethods] = useState(contact?.methods ?? []);
  const [adding, setAdding] = useState(false);
  const [pending, setPending] = useState('');
  const [duplicate, setDuplicate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const titleId = useId();
  const nameId = useId();
  const dupId = useId();

  const addPending = () => {
    const added = normaliseProfileName(pending);
    if (added === null) return;
    if (isKnownName(added, { displayName: normaliseProfileName(name), nicknames: others })) {
      setDuplicate(true);
      return;
    }
    setOthers(sortNames([...others, added]));
    setPending('');
  };

  return (
    <ModalDialog labelledBy={titleId} onCancel={onClose}>
      <form
        className={confirmStyles.body}
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          if (saving) return;
          const tidy = normaliseProfileName(name);
          if (tidy === null) {
            setNameError('Add a name.');
            document.getElementById(nameId)?.focus();
            return;
          }
          setSaving(true);
          setNameError(null);
          setError(null);
          // A name typed but not yet added is included, as in Profile.
          const extra = normaliseProfileName(pending);
          const nicknames =
            extra !== null && others.length < NICKNAMES_MAX ? [...others, extra] : others;
          const result = await save([
            { id: contact?.id ?? createId('ct'), name: tidy, nicknames, methods },
          ]);
          setSaving(false);
          if (result.ok) {
            onClose();
          } else if (result.code === 'name_taken') {
            setNameError(`You already have a contact named ${tidy}.`);
          } else if (result.code === 'too_many_contacts') {
            setError('You can save up to 200 contacts.');
          } else {
            setError("Couldn't save the contact. Try again.");
          }
        }}
      >
        <h2 id={titleId} className={confirmStyles.title}>
          {contact === null ? 'Add contact' : 'Edit contact'}
        </h2>
        <div className={styles.field}>
          <label htmlFor={nameId}>Name</label>
          <input
            id={nameId}
            type="text"
            autoComplete="off"
            maxLength={PROFILE_NAME_MAX}
            value={name}
            autoFocus
            aria-invalid={nameError !== null}
            aria-describedby={nameError !== null ? `${nameId}-error` : undefined}
            onChange={(e) => setName(e.target.value)}
          />
          {nameError !== null && (
            <p id={`${nameId}-error`} role="alert" className={styles.error}>
              {nameError}
            </p>
          )}
        </div>

        <section className={styles.section}>
          <h3 className={styles.heading}>Other names</h3>
          {others.length > 0 && (
            <ul className={styles.list}>
              {others.map((n) => (
                <li key={n} className={styles.item}>
                  <span className={styles.itemName}>{n}</span>
                  <Button
                    variant="icon"
                    size="sm"
                    className={styles.remove}
                    aria-label={`Remove ${n}`}
                    onClick={() => setOthers(others.filter((o) => o !== n))}
                  >
                    <CloseIcon className={styles.removeIcon} />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {others.length >= NICKNAMES_MAX ? (
            <p className={styles.note}>You can keep up to {NICKNAMES_MAX} other names only.</p>
          ) : !adding ? (
            <div>
              <Button
                size="sm"
                variant="ghost"
                className="link-action"
                onClick={() => setAdding(true)}
              >
                Add a name
              </Button>
            </div>
          ) : (
            <>
              <div className={styles.addRow}>
                <input
                  type="text"
                  autoComplete="off"
                  maxLength={PROFILE_NAME_MAX}
                  aria-label="Another name for this contact"
                  aria-describedby={duplicate ? dupId : undefined}
                  value={pending}
                  autoFocus
                  onChange={(e) => {
                    setPending(e.target.value);
                    setDuplicate(false);
                  }}
                  onKeyDown={(e) => {
                    // Enter adds the name; it must not submit the whole dialog.
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addPending();
                    }
                  }}
                />
                <Button
                  size="sm"
                  disabled={normaliseProfileName(pending) === null}
                  onClick={addPending}
                >
                  Add
                </Button>
              </div>
              {duplicate && (
                <p id={dupId} role="alert" className={styles.error}>
                  That&apos;s already one of their names.
                </p>
              )}
            </>
          )}
        </section>

        <section className={styles.section}>
          <h3 className={styles.heading}>Payment details</h3>
          <MethodList methods={methods} onChange={setMethods} masked />
        </section>

        {error !== null && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        <div className={confirmStyles.actions}>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
