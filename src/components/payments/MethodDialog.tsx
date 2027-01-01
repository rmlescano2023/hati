import { useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../shared/Button';
import { ModalDialog } from '../shared/ModalDialog';
import { QrCode } from '../collection/QrCode';
import { readQrImage } from '../join/readQrImage';
import { QR_UPLOAD_MAX_BYTES } from '../../lib/joinInput';
import { createId } from '../../lib/id';
import {
  PROVIDER_LABEL,
  QR_UPLOAD_MESSAGES,
  merchantName,
  methodProblems,
  parsePayMethod,
  qrProblem,
  type MethodDraft,
  type MethodField,
} from '../../lib/payMethods';
import type { EwalletProvider, PayMethod, PayMethodType } from '../../types';
import confirmStyles from '../shared/ConfirmDialog.module.css';
import styles from './MethodDialog.module.css';

type Props = {
  /** The method being edited, or null to add one. */
  method: PayMethod | null;
  onSave: (method: PayMethod) => void;
  onCancel: () => void;
};

const TYPES: { type: PayMethodType; label: string }[] = [
  { type: 'qr', label: 'QR code' },
  { type: 'bank', label: 'Bank transfer' },
  { type: 'ewallet', label: 'E-wallet' },
];

/** The fields each type shows, in the order the first bad one is focused. */
const ORDER: Record<PayMethodType, MethodField[]> = {
  qr: ['qr', 'label', 'accountName'],
  bank: ['bank', 'accountName', 'accountNumber'],
  ewallet: ['accountName', 'mobile'],
};

const emptyDraft = (type: PayMethodType, accountName = ''): MethodDraft => ({
  type,
  provider: 'gcash',
  label: '',
  bank: '',
  accountName,
  accountNumber: '',
  mobile: '',
  qr: null,
});

function draftOf(method: PayMethod | null): MethodDraft {
  if (method === null) return emptyDraft('ewallet');
  const draft = emptyDraft(method.type, method.accountName);
  if (method.type === 'qr') return { ...draft, label: method.label, qr: method.qr };
  if (method.type === 'bank') {
    return { ...draft, bank: method.bank, accountNumber: method.accountNumber };
  }
  return { ...draft, provider: method.provider, mobile: method.mobile };
}

/**
 * Adds or edits one payment method. It renders through a portal into the body, so its form is
 * never inside the Profile or Finish form in the DOM, and its submit never reaches theirs (React
 * would otherwise bubble a portal's submit to the outer form). It shows the full values: this is
 * where a payer's own details are typed and checked, so nothing is masked here (AC-M6).
 */
export function MethodDialog({ method, onSave, onCancel }: Props) {
  const [draft, setDraft] = useState(() => draftOf(method));
  const [tried, setTried] = useState(false);
  const [reading, setReading] = useState(false);
  const [uploadError, setUploadError] = useState<keyof typeof QR_UPLOAD_MESSAGES | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const base = useId();
  const id = (field: MethodField) => `${base}-${field}`;
  const problems = methodProblems(draft);
  const shown = (field: MethodField) => (tried ? problems[field] : undefined);

  const set = (patch: Partial<MethodDraft>) => setDraft((d) => ({ ...d, ...patch }));

  // Another type starts clear of the first one's fields. The account name is common to all.
  const switchType = (type: PayMethodType) => {
    if (type === draft.type) return;
    setUploadError(null);
    setDraft(emptyDraft(type, draft.accountName));
  };

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    // Whatever was there before stays after any refusal (AC-F3.3).
    if (file.size > QR_UPLOAD_MAX_BYTES) {
      setUploadError('tooLarge');
      return;
    }
    setUploadError(null);
    setReading(true);
    const result = await readQrImage(file);
    setReading(false);
    if (result.kind !== 'found') {
      setUploadError(result.kind);
      return;
    }
    const problem = qrProblem(result.text);
    if (problem !== null) {
      setUploadError(problem);
      return;
    }
    // The merchant name only fills an empty Account name, never one already typed (A6).
    setDraft((d) => ({
      ...d,
      qr: result.text,
      accountName: d.accountName.trim() === '' ? (merchantName(result.text) ?? '') : d.accountName,
    }));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setTried(true);
    const bad = ORDER[draft.type].find((f) => problems[f] !== undefined);
    if (bad !== undefined) {
      document.getElementById(id(bad))?.focus();
      return;
    }
    const mid = method?.id ?? createId('pm');
    const raw =
      draft.type === 'qr'
        ? { id: mid, type: 'qr', label: draft.label, accountName: draft.accountName, qr: draft.qr }
        : draft.type === 'bank'
          ? {
              id: mid,
              type: 'bank',
              bank: draft.bank,
              accountName: draft.accountName,
              accountNumber: draft.accountNumber,
            }
          : {
              id: mid,
              type: 'ewallet',
              provider: draft.provider,
              accountName: draft.accountName,
              mobile: draft.mobile,
            };
    const parsed = parsePayMethod(raw);
    if (parsed !== null) onSave(parsed);
  };

  const error = (field: MethodField) =>
    shown(field) !== undefined && (
      <p id={`${id(field)}-error`} role="alert" className={styles.error}>
        {shown(field)}
      </p>
    );
  const describe = (field: MethodField) =>
    shown(field) !== undefined ? `${id(field)}-error` : undefined;

  const accountName = (
    <div className={styles.field}>
      <label htmlFor={id('accountName')}>Account name</label>
      <input
        id={id('accountName')}
        type="text"
        autoComplete="off"
        value={draft.accountName}
        aria-invalid={shown('accountName') !== undefined}
        aria-describedby={describe('accountName')}
        onChange={(e) => set({ accountName: e.target.value })}
      />
      {error('accountName')}
    </div>
  );

  return createPortal(
    <ModalDialog labelledBy={`${base}-title`} onCancel={onCancel}>
      <form className={confirmStyles.body} onSubmit={submit} noValidate>
        <h2 id={`${base}-title`} className={confirmStyles.title}>
          {method === null ? 'Add payment method' : 'Edit payment method'}
        </h2>

        <fieldset className={styles.types}>
          <legend className={styles.legend}>Type</legend>
          {TYPES.map((t) => (
            <label key={t.type} className={styles.option}>
              <input
                type="radio"
                name={`${base}-type`}
                checked={draft.type === t.type}
                onChange={() => switchType(t.type)}
              />
              <span>{t.label}</span>
            </label>
          ))}
        </fieldset>

        {draft.type === 'qr' && (
          <>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>QR image</span>
              {draft.qr !== null && (
                <div className={styles.preview}>
                  <QrCode text={draft.qr} label="The payment QR as Hati will redraw it" />
                </div>
              )}
              <div>
                <Button
                  id={id('qr')}
                  size="sm"
                  aria-describedby={describe('qr')}
                  disabled={reading}
                  onClick={() => fileRef.current?.click()}
                >
                  {draft.qr === null ? 'Upload QR image' : 'Replace image'}
                </Button>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => void pick(e)}
              />
              {reading && (
                <p role="status" className={styles.note}>
                  Reading the QR…
                </p>
              )}
              {uploadError !== null && (
                <p role="alert" className={styles.error}>
                  {QR_UPLOAD_MESSAGES[uploadError]}
                </p>
              )}
              {error('qr')}
            </div>
            <div className={styles.field}>
              <label htmlFor={id('label')}>Label</label>
              <input
                id={id('label')}
                type="text"
                autoComplete="off"
                value={draft.label}
                placeholder="GCash or BPI"
                aria-invalid={shown('label') !== undefined}
                aria-describedby={describe('label')}
                onChange={(e) => set({ label: e.target.value })}
              />
              {error('label')}
            </div>
            {accountName}
          </>
        )}

        {draft.type === 'bank' && (
          <>
            <div className={styles.field}>
              <label htmlFor={id('bank')}>Bank</label>
              <input
                id={id('bank')}
                type="text"
                autoComplete="off"
                value={draft.bank}
                aria-invalid={shown('bank') !== undefined}
                aria-describedby={describe('bank')}
                onChange={(e) => set({ bank: e.target.value })}
              />
              {error('bank')}
            </div>
            {accountName}
            <div className={styles.field}>
              <label htmlFor={id('accountNumber')}>Account number</label>
              <input
                id={id('accountNumber')}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={draft.accountNumber}
                aria-invalid={shown('accountNumber') !== undefined}
                aria-describedby={describe('accountNumber')}
                onChange={(e) => set({ accountNumber: e.target.value })}
              />
              {error('accountNumber')}
            </div>
          </>
        )}

        {draft.type === 'ewallet' && (
          <>
            <fieldset className={styles.types}>
              <legend className={styles.legend}>Provider</legend>
              {(Object.keys(PROVIDER_LABEL) as EwalletProvider[]).map((p) => (
                <label key={p} className={styles.option}>
                  <input
                    type="radio"
                    name={`${base}-provider`}
                    checked={draft.provider === p}
                    onChange={() => set({ provider: p })}
                  />
                  <span>{PROVIDER_LABEL[p]}</span>
                </label>
              ))}
            </fieldset>
            {accountName}
            <div className={styles.field}>
              <label htmlFor={id('mobile')}>Mobile number</label>
              <input
                id={id('mobile')}
                type="text"
                inputMode="tel"
                autoComplete="off"
                placeholder="0917 123 4567"
                value={draft.mobile}
                aria-invalid={shown('mobile') !== undefined}
                aria-describedby={describe('mobile')}
                onChange={(e) => set({ mobile: e.target.value })}
              />
              {error('mobile')}
            </div>
          </>
        )}

        <div className={confirmStyles.actions}>
          <Button onClick={onCancel}>Cancel</Button>
          <Button type="submit" variant="primary">
            Save
          </Button>
        </div>
      </form>
    </ModalDialog>,
    document.body,
  );
}
