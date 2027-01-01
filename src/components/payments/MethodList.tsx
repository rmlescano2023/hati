import { useState } from 'react';
import { Button } from '../shared/Button';
import { QrCode } from '../collection/QrCode';
import { PAY_METHODS_MAX, PROVIDER_LABEL, methodSummary, showLabel } from '../../lib/payMethods';
import type { PayMethod } from '../../types';
import { MethodDialog } from './MethodDialog';
import styles from './MethodList.module.css';

type Props = {
  methods: PayMethod[];
  onChange: (methods: PayMethod[]) => void;
  addLabel?: string;
  /**
   * Whether numbers are hidden until a row's Show is pressed (AC-M1 to AC-M5). Required, so each
   * caller decides: Profile and the contact editor hide, the Finish editor shows. This is display
   * only, not access control.
   */
  masked: boolean;
};

/** What names a method on its buttons without giving its number away. */
const nameOf = (m: PayMethod): string =>
  m.type === 'ewallet' ? PROVIDER_LABEL[m.provider] : m.type === 'bank' ? m.bank : m.label;

/**
 * Up to 3 payment methods, the first preferred: each with Edit and Remove, and a way to make
 * another preferred. Edits stay in the caller's state until it saves, so Remove needs no confirm.
 * The Show toggles are local state, so every opening starts masked and nothing is stored (AC-M5).
 */
export function MethodList({ methods, onChange, addLabel = 'Add payment method', masked }: Props) {
  const [editing, setEditing] = useState<PayMethod | 'new' | null>(null);
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set());

  const toggle = (id: string) =>
    setShown((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const save = (method: PayMethod) => {
    onChange(
      editing === 'new'
        ? [...methods, method]
        : methods.map((m) => (m.id === method.id ? method : m)),
    );
    setEditing(null);
  };

  return (
    <div className={styles.list}>
      {methods.length === 0 && <p className={styles.empty}>No payment details yet.</p>}
      {methods.length > 0 && (
        <ul className={styles.items}>
          {methods.map((m, i) => {
            const open = shown.has(m.id);
            return (
              <li key={m.id} className={styles.item}>
                <div className={styles.line}>
                  <span className={styles.summary}>{methodSummary(m, masked && !open)}</span>
                  {i === 0 && <span className={styles.chip}>Preferred</span>}
                </div>
                <div className={styles.actions}>
                  {masked && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className={`link-action ${styles.touch}`}
                      aria-label={showLabel(m)}
                      aria-pressed={open}
                      onClick={() => toggle(m.id)}
                    >
                      {m.type === 'qr' ? (open ? 'Hide QR' : 'Show QR') : open ? 'Hide' : 'Show'}
                    </Button>
                  )}
                  {i > 0 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className={`link-action ${styles.touch}`}
                      aria-label={`Make ${nameOf(m)} preferred`}
                      onClick={() => onChange([m, ...methods.filter((o) => o.id !== m.id)])}
                    >
                      Make preferred
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className={`link-action ${styles.touch}`}
                    aria-label={`Edit ${nameOf(m)}`}
                    onClick={() => setEditing(m)}
                  >
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className={`link-action ${styles.touch}`}
                    aria-label={`Remove ${nameOf(m)}`}
                    onClick={() => onChange(methods.filter((o) => o.id !== m.id))}
                  >
                    Remove
                  </Button>
                </div>
                {masked && open && m.type === 'qr' && (
                  <div className={styles.qr}>
                    <QrCode text={m.qr} label={`${m.label} payment QR`} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {methods.length >= PAY_METHODS_MAX ? (
        <p className={styles.note}>You can save up to {PAY_METHODS_MAX}.</p>
      ) : (
        <div>
          <Button
            size="sm"
            variant="ghost"
            className="link-action"
            onClick={() => setEditing('new')}
          >
            {addLabel}
          </Button>
        </div>
      )}
      {editing !== null && (
        <MethodDialog
          method={editing === 'new' ? null : editing}
          onSave={save}
          onCancel={() => setEditing(null)}
        />
      )}
    </div>
  );
}
