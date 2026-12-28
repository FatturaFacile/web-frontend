/**
 * The digits a QR reference is made of when the user enters none: the moment to the second followed by four random
 * digits. One is kept per slip, so that the preview and the printed file carry the same reference.
 */
export function newAutoReference(now = new Date()): string {
  const stamp = [
    now.getMonth() + 1,
    now.getDate(),
    now.getHours(),
    now.getMinutes(),
    now.getSeconds(),
  ]
    .map((part) => String(part).padStart(2, '0'))
    .join('');
  const random = crypto.getRandomValues(new Uint16Array(1))[0] % 10_000;
  return `${now.getFullYear()}${stamp}${String(random).padStart(4, '0')}`;
}
