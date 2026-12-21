/**
 * Deterministic SVG evidence artefacts for the seeded campaigns.
 * They are ordinary files: the backend hashes the bytes and anchors the hash.
 */

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function frame(title: string, subtitle: string, body: string, accent = '#f59e0b'): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800" font-family="Segoe UI, Helvetica, Arial, sans-serif">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0b1220"/><stop offset="1" stop-color="#1e293b"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${accent}"/><stop offset="1" stop-color="#22c55e"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="800" fill="url(#sky)"/>
  <rect x="0" y="640" width="1200" height="160" fill="#020617" opacity="0.75"/>
  <text x="56" y="92" font-size="40" font-weight="700" fill="#f8fafc">${esc(title)}</text>
  <text x="56" y="134" font-size="22" fill="#94a3b8">${esc(subtitle)}</text>
  <rect x="56" y="156" width="180" height="6" rx="3" fill="url(#accent)"/>
  ${body}
  <text x="56" y="700" font-size="20" fill="#e2e8f0">Proof of Impact · field evidence sample · rendered for demo</text>
  <text x="56" y="734" font-size="17" fill="#94a3b8">SHA-256 of this exact file is anchored on the Stellar testnet campaign contract.</text>
</svg>`;
}

export function solarFieldPhoto(village: string, lamps: number): Buffer {
  const rows: string[] = [];
  const cols = 8;
  for (let i = 0; i < lamps && i < 40; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = 120 + col * 122;
    const y = 250 + row * 100;
    rows.push(
      `<g transform="translate(${x},${y})">
        <rect x="0" y="46" width="10" height="52" fill="#475569"/>
        <rect x="-26" y="30" width="62" height="20" rx="4" fill="#0ea5e9"/>
        <rect x="-20" y="34" width="50" height="6" rx="2" fill="#bae6fd" opacity="0.7"/>
        <circle cx="5" cy="22" r="20" fill="#fde68a" opacity="0.28"/>
        <circle cx="5" cy="22" r="9" fill="#fef08a"/>
      </g>`,
    );
  }
  return Buffer.from(
    frame(
      `Field photo — ${village}`,
      `${lamps} solar lamps installed and lit during the evening verification visit`,
      `${rows.join('')}
      <text x="56" y="206" font-size="18" fill="#64748b">UNVERIFIED SAMPLE ARTEFACT — illustrates the kind of file an NGO uploads</text>`,
      '#f59e0b',
    ),
  );
}

export function receiptInvoice(invoiceNo: string, vendor: string, lines: Array<[string, number]>, total: number): Buffer {
  const rows = lines
    .map(
      ([label, amt], i) => `<text x="120" y="${320 + i * 46}" font-size="24" fill="#e2e8f0">${esc(label)}</text>
      <text x="1080" y="${320 + i * 46}" font-size="24" fill="#e2e8f0" text-anchor="end">${amt.toFixed(2)} TUSDC</text>
      <line x1="120" y1="${336 + i * 46}" x2="1080" y2="${336 + i * 46}" stroke="#334155" stroke-width="1"/>`,
    )
    .join('');
  const totalY = 320 + lines.length * 46 + 40;
  return Buffer.from(
    frame(
      `Supplier invoice ${invoiceNo}`,
      `${vendor} · paid from programme funds · itemised`,
      `<rect x="90" y="230" width="1020" height="${totalY - 200}" rx="18" fill="#0f172a" stroke="#334155" stroke-width="2"/>
      <text x="120" y="280" font-size="22" fill="#94a3b8">Item</text>
      <text x="1080" y="280" font-size="22" fill="#94a3b8" text-anchor="end">Amount</text>
      ${rows}
      <text x="120" y="${totalY}" font-size="28" font-weight="700" fill="#f8fafc">TOTAL</text>
      <text x="1080" y="${totalY}" font-size="28" font-weight="700" fill="#22c55e" text-anchor="end">${total.toFixed(2)} TUSDC</text>`,
      '#22c55e',
    ),
  );
}

export function sitePhoto(title: string, subtitle: string, caption: string): Buffer {
  return Buffer.from(
    frame(
      title,
      subtitle,
      `<rect x="90" y="230" width="1020" height="380" rx="18" fill="#0f172a" stroke="#334155" stroke-width="2"/>
      <circle cx="360" cy="420" r="120" fill="#0ea5e9" opacity="0.18"/>
      <rect x="300" y="330" width="120" height="170" rx="16" fill="#38bdf8" opacity="0.6"/>
      <rect x="520" y="380" width="420" height="120" rx="60" fill="#f59e0b" opacity="0.35"/>
      <text x="600" y="560" font-size="24" fill="#e2e8f0" text-anchor="middle">${esc(caption)}</text>`,
      '#38bdf8',
    ),
  );
}

export function poorReceipt(): Buffer {
  return Buffer.from(
    frame(
      'Handwritten note — "water project costs"',
      'Not itemised · no vendor name · no registration number · no date',
      `<rect x="240" y="260" width="720" height="300" rx="10" fill="#fef9c3" transform="rotate(-2 600 410)"/>
      <text x="300" y="350" font-size="34" fill="#713f12" font-family="Comic Sans MS, cursive">Water project costs — 150</text>
      <text x="300" y="410" font-size="30" fill="#713f12" font-family="Comic Sans MS, cursive">paid cash, receipt later</text>
      <text x="300" y="470" font-size="26" fill="#713f12" font-family="Comic Sans MS, cursive">— signed, someone</text>`,
      '#ef4444',
    ),
  );
}

export function blurrySitePhoto(): Buffer {
  return Buffer.from(
    frame(
      'Site photo — claimed school borehole',
      'No geo-tag · EXIF stripped · location does not match the school coordinates',
      `<rect x="90" y="230" width="1020" height="380" rx="18" fill="#1e293b" stroke="#334155" stroke-width="2"/>
      <rect x="300" y="300" width="600" height="240" rx="20" fill="#475569"/>
      <text x="600" y="440" font-size="30" fill="#cbd5e1" text-anchor="middle">[ image too blurry to verify ]</text>`,
      '#ef4444',
    ),
  );
}
