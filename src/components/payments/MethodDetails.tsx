import { useRef, useState } from 'react';
import { Button } from '../shared/Button';
import { QrCode } from '../collection/QrCode';
import { saveQrFile } from '../collection/saveQr';
import {
  copyText,
  formatAccountNumber,
  formatMobile,
  maskAccountNumber,
  maskMobile,
  methodHeading,
  showLabel,
} from '../../lib/payMethods';
import { payQrFileName } from '../../lib/soaName';
import type { PayMethod } from '../../types';
import styles from './MethodDetails.module.css';

type Props = {
  methods: PayMethod[];
  /** Whose details these are, for the labels and the saved QR's file name. */
  member: string;
  /** Whether the first of several is tagged Preferred. */
  preferredTag: boolean;
  /** Shows Copy and Save QR. */
  actions?: boolean;
  /**
   * Hides numbers and QR images until Show is pressed (AC-M1 to AC-M5). Only a friend's row sets
   * it; the "How to pay" dialog never does, because a payer needs the full number (AC-M7).
   */
  masked?: boolean;
};

const COPIED_MS = 2000;

/** One person's payment details, read-only: a block per method, numbers formatted for reading. */
export function MethodDetails({
  methods,
  member,
  preferredTag,
  actions = false,
  masked = false,
}: Props) {
  const [numbersShown, setNumbersShown] = useState(false);
  const [qrsShown, setQrsShown] = useState<ReadonlySet<string>>(new Set());
  const [copied, setCopied] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState<string | null>(null);
  const [qrNote, setQrNote] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const numberEls = useRef(new Map<string, HTMLElement>());

  const hideNumbers = masked && !numbersShown;
  const hasNumber = methods.some((m) => m.type !== 'qr');

  const copy = async (m: Extract<PayMethod, { type: 'bank' | 'ewallet' }>) => {
    setCopyFailed(null);
    try {
      await navigator.clipboard.writeText(copyText(m));
      setCopied(m.id);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(null), COPIED_MS);
    } catch {
      // No clipboard, or it refused: the number is selected for the user to copy.
      const el = numberEls.current.get(m.id);
      if (el) window.getSelection()?.selectAllChildren(el);
      setCopyFailed(m.id);
    }
  };

  const saveQr = async (m: Extract<PayMethod, { type: 'qr' }>) => {
    setQrNote(null);
    const result = await saveQrFile(
      m.qr,
      `${m.label} · ${m.accountName}`,
      payQrFileName(member, m.label),
    );
    if (result === 'failed') setQrNote("Couldn't save the QR. Try again.");
    else if (result === 'downloaded') setQrNote('QR image downloaded');
  };

  const toggleQr = (id: string) =>
    setQrsShown((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <div className={styles.details}>
      {masked && hasNumber && (
        <div>
          <Button
            size="sm"
            variant="ghost"
            className={`link-action ${styles.touch}`}
            aria-label={`Show ${member}'s numbers`}
            aria-pressed={numbersShown}
            onClick={() => setNumbersShown((v) => !v)}
          >
            {numbersShown ? 'Hide' : 'Show'}
          </Button>
        </div>
      )}
      {methods.map((m, i) => (
        <section key={m.id} className={styles.block} aria-label={methodHeading(m)}>
          <div className={styles.heading}>
            <h3 className={styles.title}>{methodHeading(m)}</h3>
            {preferredTag && methods.length >= 2 && i === 0 && (
              <span className={styles.chip}>Preferred</span>
            )}
          </div>
          <p className={styles.name}>{m.accountName}</p>
          {m.type === 'bank' && <p className={styles.line}>{m.bank}</p>}
          {m.type !== 'qr' && (
            <p
              className={styles.number}
              ref={(el) => {
                if (el) numberEls.current.set(m.id, el);
                else numberEls.current.delete(m.id);
              }}
            >
              {m.type === 'bank'
                ? hideNumbers
                  ? maskAccountNumber(m.accountNumber)
                  : formatAccountNumber(m.accountNumber)
                : hideNumbers
                  ? maskMobile(m.mobile)
                  : formatMobile(m.mobile)}
            </p>
          )}
          {m.type === 'qr' &&
            (masked && !qrsShown.has(m.id) ? (
              <Button
                size="sm"
                variant="ghost"
                className={`link-action ${styles.touch}`}
                aria-label={showLabel(m)}
                aria-pressed={false}
                onClick={() => toggleQr(m.id)}
              >
                Show QR
              </Button>
            ) : (
              <>
                <div className={styles.qr}>
                  <QrCode text={m.qr} label={`${methodHeading(m)} payment QR`} />
                </div>
                {masked && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className={`link-action ${styles.touch}`}
                    aria-label={showLabel(m)}
                    aria-pressed
                    onClick={() => toggleQr(m.id)}
                  >
                    Hide QR
                  </Button>
                )}
              </>
            ))}
          {actions && m.type !== 'qr' && (
            <div>
              <Button size="sm" onClick={() => void copy(m)}>
                {copied === m.id ? 'Copied' : 'Copy'}
              </Button>
            </div>
          )}
          {actions && m.type === 'qr' && (
            <div>
              <Button size="sm" onClick={() => void saveQr(m)}>
                Save QR
              </Button>
            </div>
          )}
          {copyFailed === m.id && (
            <p role="alert" className={styles.error}>
              Couldn&apos;t copy. Select the number and copy it yourself.
            </p>
          )}
        </section>
      ))}
      {qrNote !== null && (
        <p role="status" className={qrNote.startsWith("Couldn't") ? styles.error : styles.note}>
          {qrNote}
        </p>
      )}
    </div>
  );
}
