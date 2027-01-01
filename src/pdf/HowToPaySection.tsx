import { Path, Svg, Text, View } from '@react-pdf/renderer';
import { styles } from './styles';
import { formatAccountNumber, formatMobile, methodHeading } from '../lib/payMethods';
import { encodeQr, qrPath } from '../lib/qr';
import { breakLongWords } from '../lib/soaName';
import type { PayMethod, PayTo, PayToEntry } from '../types';

/** Side of a printed payment QR in points, quiet zone included. */
const PAY_QR_PT = 110;
/** Hyphenation is off, so a long name is cut by hand to stay inside its column. */
const WORD_MAX = 40;

function MethodRow({ method, tag }: { method: PayMethod; tag: boolean }) {
  // Printed in full: a payer needs every digit, which is why masking is for lists only (AC-M7).
  const number =
    method.type === 'bank'
      ? formatAccountNumber(method.accountNumber)
      : method.type === 'ewallet'
        ? formatMobile(method.mobile)
        : null;
  const matrix = method.type === 'qr' ? encodeQr(method.qr) : null;
  const units = matrix === null ? 0 : matrix.length + 8;
  return (
    <View style={styles.payMethod}>
      {matrix !== null && (
        <Svg
          width={PAY_QR_PT}
          height={PAY_QR_PT}
          viewBox={`0 0 ${units} ${units}`}
          style={{ marginRight: 12 }}
        >
          <Path d={qrPath(matrix)} fill="#000000" />
        </Svg>
      )}
      <View style={{ flexShrink: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={styles.payMethodLabel}>
            {breakLongWords(methodHeading(method), WORD_MAX)}
          </Text>
          {tag && <Text style={styles.payPreferred}>Preferred</Text>}
        </View>
        <Text style={styles.payDetail}>{breakLongWords(method.accountName, WORD_MAX)}</Text>
        {method.type === 'bank' && (
          <Text style={styles.payDetail}>{breakLongWords(method.bank, WORD_MAX)}</Text>
        )}
        {number !== null && <Text style={styles.payNumber}>{number}</Text>}
      </View>
    </View>
  );
}

/** One receiver and their methods, never split across a page (AC-F1.27). */
function ReceiverBlock({ entry }: { entry: PayToEntry }) {
  return (
    <View style={styles.payBlock} wrap={false}>
      <Text style={styles.payName}>{breakLongWords(entry.member, WORD_MAX)}</Text>
      {entry.methods.map((method, i) => (
        <MethodRow key={method.id} method={method} tag={i === 0 && entry.methods.length >= 2} />
      ))}
    </View>
  );
}

/**
 * Page 1's "How to pay", under Net Balances: each receiver's methods as fixed at Finish, in saved
 * order. The heading, its line and the first receiver stay together so the heading is never left
 * alone at the foot of a page. No amounts are printed: the Final Settlement says who and how much.
 */
export function HowToPaySection({ payTo }: { payTo: PayTo }) {
  const [first, ...rest] = payTo;
  return (
    <View style={styles.section}>
      <View wrap={false}>
        <Text style={styles.sectionTitle}>How to pay</Text>
        <Text style={styles.payIntro}>
          Pay each person you owe using their details below. The Final Settlement above says who and
          how much.
        </Text>
        <ReceiverBlock entry={first} />
      </View>
      {rest.map((entry) => (
        <ReceiverBlock key={entry.member} entry={entry} />
      ))}
    </View>
  );
}
