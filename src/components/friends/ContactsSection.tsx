import { useState } from 'react';
import { Button } from '../shared/Button';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { QrCode } from '../collection/QrCode';
import { useContacts } from '../../hooks/useContacts';
import { compareNames, joinNames } from '../../lib/format';
import { methodSummary } from '../../lib/payMethods';
import type { Contact } from '../../types';
import { ContactEditorDialog } from './ContactEditorDialog';
import styles from './ContactsSection.module.css';

/**
 * The account's saved contacts: people who aren't on Hati, with their payment details, which Hati
 * fills in at Finish. It loads on its own, apart from anything else on the Friends page, and the
 * page that mounts it decides where it goes. Numbers are masked until a row's Show is pressed; the
 * toggles are local state, so closing the page masks everything again (AC-M5).
 */
export function ContactsSection() {
  const contacts = useContacts();
  const [editing, setEditing] = useState<Contact | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Contact | null>(null);
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set());
  const [deleteFailed, setDeleteFailed] = useState<string | null>(null);

  const toggle = (id: string) =>
    setShown((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const sorted = [...contacts.contacts].sort((a, b) => compareNames(a.name, b.name));

  return (
    <section className={styles.section} aria-labelledby="contacts-heading">
      <div className={styles.top}>
        <h3 id="contacts-heading" className={styles.heading}>
          Saved contacts
        </h3>
        {contacts.status === 'ready' && (
          <Button size="sm" onClick={() => setEditing('new')}>
            Add contact
          </Button>
        )}
      </div>

      {contacts.status === 'loading' && (
        <p role="status" className={styles.note}>
          Loading your saved contacts…
        </p>
      )}
      {contacts.status === 'error' && (
        <>
          <p role="alert" className={styles.note}>
            Couldn&apos;t load your saved contacts.
          </p>
          <div>
            <Button size="sm" onClick={contacts.reload}>
              Try again
            </Button>
          </div>
        </>
      )}
      {contacts.status === 'ready' && sorted.length === 0 && (
        <p className={styles.note}>
          No saved contacts. Save the payment details of people who aren&apos;t on Hati, and Hati
          fills them in when you finish a session. Details you save at Finish show up here too.
        </p>
      )}
      {contacts.status === 'ready' && sorted.length > 0 && (
        <ul className={styles.list}>
          {sorted.map((c) => {
            const preferred = c.methods[0];
            const open = shown.has(c.id);
            return (
              <li key={c.id} className={styles.item}>
                <span className={styles.name}>{c.name}</span>
                {c.nicknames.length > 0 && (
                  <span className={styles.note}>Also goes by {joinNames(c.nicknames)}</span>
                )}
                <span className={styles.summary}>
                  {preferred ? methodSummary(preferred, !open) : 'No payment details yet.'}
                </span>
                {preferred && (
                  <div>
                    <Button
                      size="sm"
                      variant="ghost"
                      className={`link-action ${styles.touch}`}
                      aria-label={
                        preferred.type === 'qr' ? `Show ${c.name}'s QR` : `Show ${c.name}'s numbers`
                      }
                      aria-pressed={open}
                      onClick={() => toggle(c.id)}
                    >
                      {preferred.type === 'qr'
                        ? open
                          ? 'Hide QR'
                          : 'Show QR'
                        : open
                          ? 'Hide'
                          : 'Show'}
                    </Button>
                  </div>
                )}
                {preferred?.type === 'qr' && open && (
                  <div className={styles.qr}>
                    <QrCode text={preferred.qr} label={`${preferred.label} payment QR`} />
                  </div>
                )}
                <div className={styles.actions}>
                  <Button
                    size="sm"
                    variant="ghost"
                    className={`link-action ${styles.touch}`}
                    aria-label={`Edit ${c.name}`}
                    onClick={() => setEditing(c)}
                  >
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className={`link-action ${styles.touch}`}
                    aria-label={`Delete ${c.name}`}
                    onClick={() => setDeleting(c)}
                  >
                    Delete
                  </Button>
                </div>
                {deleteFailed === c.id && (
                  <p role="alert" className={styles.error}>
                    Couldn&apos;t delete {c.name}. Try again.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {editing !== null && (
        <ContactEditorDialog
          contact={editing === 'new' ? null : editing}
          save={contacts.save}
          onClose={() => setEditing(null)}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={deleting === null ? '' : `Delete ${deleting.name}?`}
        message="Hati won't fill in their details at Finish any more. Sessions already finished keep what their SOA shows."
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          const target = deleting;
          setDeleting(null);
          if (target === null) return;
          setDeleteFailed(null);
          if (!(await contacts.remove(target.id))) setDeleteFailed(target.id);
        }}
      />
    </section>
  );
}
