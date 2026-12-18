// Draws a QR code as inline SVG. The library is loaded by a <script> tag (assets/js/vendor/qrcode.js).
export function qrSvg(text, label = 'QR code') {
  const qr = window.qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 8, scalable: true, alt: label });
}

export const verifyUrl = (code) => `${location.origin}/verify.html${code ? `?c=${encodeURIComponent(code)}` : ''}`;
