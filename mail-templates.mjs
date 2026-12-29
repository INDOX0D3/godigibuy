export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[ch]);
}

function layout({ preheader, badge, title, contentHtml, footnote }) {
  const safePreheader = esc(preheader || title);
  const safeBadge = badge
    ? `<div style="display:inline-block;margin:0 0 14px;padding:4px 10px;border-radius:999px;background:#FEF6E3;border:1px solid #F8DC99;color:#8A5D00;font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;">${esc(badge)}</div>`
    : "";
  const safeFooter = footnote
    ? `<p style="margin:20px 0 0;padding-top:16px;border-top:1px solid #E6E9EF;font-size:12px;line-height:1.6;color:#737B8C;">${esc(footnote)}</p>`
    : "";
  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
</head>
<body style="margin:0;padding:0;background:#F7F8FA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#172033;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${safePreheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F7F8FA;padding:32px 16px;">
  <tr>
    <td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #E6E9EF;box-shadow:0 8px 24px rgba(17,28,40,0.06);">
        <tr>
          <td style="background:#03112E;padding:22px 28px;border-bottom:3px solid #F5B82E;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td style="width:30px;height:30px;border-radius:8px;background:#ffffff;text-align:center;vertical-align:middle;color:#03112E;font-size:17px;font-weight:800;line-height:30px;">G<span style="color:#DFA01B;">&#8599;</span></td>
                <td style="padding-left:10px;font-size:19px;font-weight:800;letter-spacing:-0.02em;color:#ffffff;">godigi<span style="color:#F5B82E;">buy</span>.com</td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:30px 28px 26px;">
            ${safeBadge}
            <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;font-weight:700;color:#172033;letter-spacing:-0.02em;">${esc(title)}</h1>
            ${contentHtml}
            ${safeFooter}
          </td>
        </tr>
        <tr>
          <td style="padding:16px 28px;background:#f7f9fc;border-top:1px solid #E6E9EF;font-size:12px;line-height:1.5;color:#737B8C;text-align:center;">
            Email otomatis dari <strong style="color:#172033;">GoDigiBuy</strong>. Mohon jangan membalas email ini.
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

export function renderOtpEmail({ name, code, expiresMinutes = 10 }) {
  const safeName = esc(name);
  const safeCode = esc(code);
  const subject = `${code} adalah kode OTP pendaftaran GoDigiBuy`;
  const text = [
    `Halo ${name},`,
    `Gunakan kode OTP 6 digit berikut untuk mengaktifkan akun GoDigiBuy kamu:`,
    `${code}`,
    `Kode berlaku selama ${expiresMinutes} menit dan jangan bagikan kode ini kepada siapa pun.`,
    `Abaikan email ini jika kamu tidak merasa mendaftar.`,
    `GoDigiBuy`,
  ].join("\n\n");
  const html = layout({
    preheader: `Kode OTP pendaftaranmu: ${code} (berlaku ${expiresMinutes} menit)`,
    badge: "Verifikasi Pendaftaran",
    title: "Kode OTP kamu siap dipakai",
    contentHtml: `
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475467;">Halo <strong style="color:#172033;">${safeName}</strong>, masukkan kode 6 digit berikut untuk menyelesaikan pendaftaran dan mengaktifkan akun GoDigiBuy kamu:</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px;">
        <tr>
          <td align="center" style="padding:22px 16px;background:#f7f9fc;border:2px dashed #F5B82E;border-radius:12px;">
            <div style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:34px;font-weight:800;letter-spacing:10px;padding-left:10px;color:#172033;line-height:1.1;">${safeCode}</div>
            <div style="margin-top:8px;font-size:12px;color:#737B8C;">Berlaku selama <strong style="color:#172033;">${esc(expiresMinutes)} menit</strong></div>
          </td>
        </tr>
      </table>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#475467;">Demi keamanan akun, <strong style="color:#a33232;">jangan bagikan kode ini kepada siapa pun</strong>, termasuk pihak yang mengaku dari GoDigiBuy.</p>
    `,
    footnote: "Jika kamu tidak merasa mendaftar di GoDigiBuy, cukup abaikan email ini. Akun tidak akan dibuat tanpa memasukkan kode OTP.",
  });
  return { subject, text, html };
}

export function renderActionEmail({ badge, title, message, details = [], ctaLabel, ctaUrl, footnote }) {
  const detailRows = details
    .filter((item) => item && item.label && item.value != null)
    .map(
      (item) => `
      <tr>
        <td style="padding:7px 0;font-size:13px;color:#737B8C;border-bottom:1px solid #edf1f6;">${esc(item.label)}</td>
        <td align="right" style="padding:7px 0;font-size:13px;font-weight:650;color:#172033;border-bottom:1px solid #edf1f6;">${esc(item.value)}</td>
      </tr>`,
    )
    .join("");
  const detailBlock = detailRows
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 6px;padding:4px 16px;background:#f7f9fc;border:1px solid #E6E9EF;border-radius:10px;">${detailRows}</table>`
    : "";
  const buttonBlock =
    ctaLabel && ctaUrl
      ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 6px;">
          <tr>
            <td style="border-radius:8px;background:#06183D;">
              <a href="${esc(ctaUrl)}" target="_blank" rel="noopener" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:650;color:#ffffff;text-decoration:none;border-radius:8px;">${esc(ctaLabel)}</a>
            </td>
          </tr>
        </table>
        <p style="margin:10px 0 0;font-size:12px;line-height:1.5;color:#737B8C;word-break:break-all;">Atau buka tautan: <a href="${esc(ctaUrl)}" style="color:#8A5D00;text-decoration:underline;">${esc(ctaUrl)}</a></p>`
      : "";
  const textParts = [message];
  if (details.length) {
    textParts.push(details.filter((d) => d && d.label && d.value != null).map((d) => `${d.label}: ${d.value}`).join("\n"));
  }
  if (ctaUrl) textParts.push(ctaUrl);
  textParts.push("GoDigiBuy");
  const text = textParts.join("\n\n");
  const html = layout({
    preheader: message,
    badge,
    title,
    contentHtml: `
      <p style="margin:0;font-size:14px;line-height:1.65;color:#475467;">${esc(message)}</p>
      ${detailBlock}
      ${buttonBlock}
    `,
    footnote,
  });
  return { text, html };
}
