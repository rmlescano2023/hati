/** Larger pictures are refused before decoding. 20 MB, as the phone's Photos app counts it. */
export const QR_UPLOAD_MAX_BYTES = 20 * 1024 * 1024;
/** Pictures are scaled so their long side is at most this before scanning. */
export const QR_SCAN_MAX_SIDE = 1600;

/** The canvas size a picture is scanned at: never larger than the picture, never zero. */
export function scanSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, QR_SCAN_MAX_SIDE / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export type JoinInputMessage =
  'notInviteLink' | 'noQr' | 'notInviteQr' | 'badImage' | 'tooLarge' | 'readerFailed' | 'reading';

/** What "New Collection" says under its field. `reading` is a status; the rest are errors. */
export const JOIN_INPUT_MESSAGES: Record<JoinInputMessage, string> = {
  notInviteLink: "That isn't a Hati invite link. Paste the whole link, or upload the QR code.",
  noQr: "Couldn't find a QR code in that image. Try a clearer screenshot, or paste the link instead.",
  notInviteQr: "That QR code isn't a Hati invite.",
  badImage: "Couldn't open that image. Try a screenshot saved as PNG or JPEG.",
  tooLarge: 'That image is too large. Try a screenshot of the QR instead.',
  readerFailed: "Couldn't load the QR reader. Check your connection and try again.",
  reading: 'Reading the QR…',
};

/** The Add friend dialog's texts: the picture messages are the Join dialog's, word for word (A19). */
export const ADD_FRIEND_MESSAGES: Record<JoinInputMessage, string> = {
  ...JOIN_INPUT_MESSAGES,
  notInviteLink: "That isn't a Hati add-me link. Paste the whole link, or upload the QR code.",
  notInviteQr: "That QR code isn't a Hati add-me link.",
};
