import { config } from '../../config/env.js';
import { escapeHtml } from '../utils/response.js';

const BRAND_COLOR = '#630E2B';

/**
 * All user-facing text of emails and server-rendered pages, in English and Arabic.
 * Values passed to the functions are plain text; they are HTML-escaped where they are used.
 */
const STRINGS = {
  en: {
    dir: 'ltr',
    greeting: (name) => `Hi ${name},`,
    footer: (app) =>
      `You received this email because of an action on your ${app} account. If it wasn't you, you can ignore this message.`,
    orOpen: 'Or open this link:',
    activation: {
      subject: (app) => `Confirm your ${app} account`,
      title: 'Confirm your email',
      body: 'Please confirm your email address to activate your account.',
      button: 'Confirm email',
      expiry: (hours) => `This link expires in ${hours} hours.`,
    },
    resetCode: {
      subject: (app) => `Your ${app} password reset code`,
      title: 'Reset your password',
      body: 'Use this code to reset your password:',
      expiry: (minutes) => `The code expires in ${minutes} minutes. Never share it with anyone.`,
    },
    passwordChanged: {
      subject: (app) => `Your ${app} password was changed`,
      title: 'Password changed',
      body: 'The password for your account was just changed and other devices were signed out.',
      warning: "If you didn't do this, reset your password immediately from the app.",
    },
    emailChangeConfirm: {
      subject: (app) => `Confirm your new ${app} email`,
      title: 'Confirm your new email',
      body: 'Confirm this address to make it the new email for your account.',
      button: 'Confirm new email',
    },
    emailChanged: {
      subject: (app) => `Your ${app} email was changed`,
      title: 'Email address changed',
      body: 'Your account email was changed to',
      warning: "If you didn't do this, contact support right away.",
    },
    pages: {
      emailConfirmed: ['Email confirmed', 'Your account is active. You can now log in.'],
      emailUpdated: ['Email updated', 'Your new email address is confirmed. Please log in again.'],
      linkInvalid: ['Link not valid', 'This link is invalid or has expired.'],
      close: (app) => `You can close this page and return to the ${app} app.`,
    },
  },
  ar: {
    dir: 'rtl',
    greeting: (name) => `مرحبًا ${name}،`,
    footer: (app) => `وصلتك هذه الرسالة بسبب إجراء على حسابك في ${app}. إذا لم تكن أنت، يمكنك تجاهلها.`,
    orOpen: 'أو افتح هذا الرابط:',
    activation: {
      subject: (app) => `تأكيد حسابك في ${app}`,
      title: 'تأكيد البريد الإلكتروني',
      body: 'يرجى تأكيد عنوان بريدك الإلكتروني لتفعيل حسابك.',
      button: 'تأكيد البريد الإلكتروني',
      expiry: (hours) => `تنتهي صلاحية هذا الرابط خلال ${hours} ساعة.`,
    },
    resetCode: {
      subject: (app) => `رمز إعادة تعيين كلمة المرور في ${app}`,
      title: 'إعادة تعيين كلمة المرور',
      body: 'استخدم هذا الرمز لإعادة تعيين كلمة المرور:',
      expiry: (minutes) => `تنتهي صلاحية الرمز خلال ${minutes} دقائق. لا تشاركه مع أي شخص.`,
    },
    passwordChanged: {
      subject: (app) => `تم تغيير كلمة المرور لحسابك في ${app}`,
      title: 'تم تغيير كلمة المرور',
      body: 'تم تغيير كلمة المرور لحسابك للتو، وتم تسجيل الخروج من الأجهزة الأخرى.',
      warning: 'إذا لم تقم بذلك، فأعد تعيين كلمة المرور فورًا من التطبيق.',
    },
    emailChangeConfirm: {
      subject: (app) => `تأكيد بريدك الإلكتروني الجديد في ${app}`,
      title: 'تأكيد البريد الإلكتروني الجديد',
      body: 'أكِّد هذا العنوان ليصبح البريد الإلكتروني الجديد لحسابك.',
      button: 'تأكيد البريد الجديد',
    },
    emailChanged: {
      subject: (app) => `تم تغيير البريد الإلكتروني لحسابك في ${app}`,
      title: 'تم تغيير البريد الإلكتروني',
      body: 'تم تغيير البريد الإلكتروني لحسابك إلى',
      warning: 'إذا لم تقم بذلك، فتواصل مع الدعم فورًا.',
    },
    pages: {
      emailConfirmed: ['تم تأكيد البريد الإلكتروني', 'تم تفعيل حسابك. يمكنك الآن تسجيل الدخول.'],
      emailUpdated: [
        'تم تحديث البريد الإلكتروني',
        'تم تأكيد بريدك الإلكتروني الجديد. يرجى تسجيل الدخول مرة أخرى.',
      ],
      linkInvalid: ['الرابط غير صالح', 'هذا الرابط غير صالح أو انتهت صلاحيته.'],
      close: (app) => `يمكنك إغلاق هذه الصفحة والعودة إلى تطبيق ${app}.`,
    },
  },
};

const strings = (lang) => STRINGS[lang] ?? STRINGS.en;
const app = () => config.appName;

/** Links, codes and email addresses stay left-to-right inside Arabic text. */
const ltr = (value) => `<span dir="ltr" style="unicode-bidi:embed;">${escapeHtml(value)}</span>`;

/**
 * Minimal, table-based layout with inline styles: that is what renders consistently across
 * email clients. Arabic emails use dir="rtl" and right-aligned text.
 */
const layout = ({ title, bodyHtml, lang }) => {
  const t = strings(lang);
  const align = t.dir === 'rtl' ? 'right' : 'left';
  return `<!DOCTYPE html>
<html lang="${lang}" dir="${t.dir}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body dir="${t.dir}" style="margin:0;padding:0;background:#f5f1f2;font-family:Segoe UI,Tahoma,Arial,sans-serif;color:#1f1f1f;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f1f2;padding:24px 0;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:12px;overflow:hidden;text-align:${align};">
        <tr><td style="background:${BRAND_COLOR};padding:20px 24px;color:#ffffff;font-size:20px;font-weight:600;">${escapeHtml(app())}</td></tr>
        <tr><td style="padding:28px 24px;">
          <h1 style="margin:0 0 16px;font-size:22px;color:${BRAND_COLOR};">${escapeHtml(title)}</h1>
          ${bodyHtml}
        </td></tr>
        <tr><td style="padding:16px 24px;background:#faf7f8;font-size:12px;color:#6b6b6b;">${escapeHtml(t.footer(app()))}</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
};

const paragraph = (text, style = '') => `<p style="${style}">${escapeHtml(text)}</p>`;
const note = (text) => paragraph(text, 'font-size:13px;color:#6b6b6b;');

const button = (href, label, lang) =>
  `<p style="margin:24px 0;"><a href="${escapeHtml(href)}" style="background:${BRAND_COLOR};color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:8px;display:inline-block;font-weight:600;">${escapeHtml(label)}</a></p>
   <p style="font-size:12px;color:#6b6b6b;word-break:break-all;">${escapeHtml(strings(lang).orOpen)} ${ltr(href)}</p>`;

const message = ({ lang, subject, title, bodyHtml, textLines }) => ({
  subject,
  html: layout({ title, bodyHtml, lang }),
  text: textLines.join('\n\n'),
});

export const activationEmail = ({ userName, link, ttlHours, lang = 'en' }) => {
  const t = strings(lang);
  const s = t.activation;
  return message({
    lang,
    subject: s.subject(app()),
    title: s.title,
    bodyHtml: `${paragraph(t.greeting(userName))}${paragraph(s.body)}${button(link, s.button, lang)}${note(s.expiry(ttlHours))}`,
    textLines: [t.greeting(userName), s.body, link, s.expiry(ttlHours)],
  });
};

export const passwordResetCodeEmail = ({ userName, code, ttlMinutes, lang = 'en' }) => {
  const t = strings(lang);
  const s = t.resetCode;
  return message({
    lang,
    subject: s.subject(app()),
    title: s.title,
    bodyHtml: `${paragraph(t.greeting(userName))}${paragraph(s.body)}
      <p dir="ltr" style="font-size:32px;letter-spacing:8px;font-weight:700;margin:20px 0;color:${BRAND_COLOR};text-align:center;">${escapeHtml(code)}</p>
      ${note(s.expiry(ttlMinutes))}`,
    textLines: [t.greeting(userName), `${s.body} ${code}`, s.expiry(ttlMinutes)],
  });
};

export const passwordChangedEmail = ({ userName, lang = 'en' }) => {
  const t = strings(lang);
  const s = t.passwordChanged;
  return message({
    lang,
    subject: s.subject(app()),
    title: s.title,
    bodyHtml: `${paragraph(t.greeting(userName))}${paragraph(s.body)}${paragraph(s.warning)}`,
    textLines: [t.greeting(userName), s.body, s.warning],
  });
};

export const emailChangeConfirmationEmail = ({ userName, link, ttlHours, lang = 'en' }) => {
  const t = strings(lang);
  const s = t.emailChangeConfirm;
  const expiry = t.activation.expiry(ttlHours);
  return message({
    lang,
    subject: s.subject(app()),
    title: s.title,
    bodyHtml: `${paragraph(t.greeting(userName))}${paragraph(s.body)}${button(link, s.button, lang)}${note(expiry)}`,
    textLines: [t.greeting(userName), s.body, link, expiry],
  });
};

export const emailChangedNoticeEmail = ({ userName, newEmail, lang = 'en' }) => {
  const t = strings(lang);
  const s = t.emailChanged;
  return message({
    lang,
    subject: s.subject(app()),
    title: s.title,
    bodyHtml: `${paragraph(t.greeting(userName))}<p>${escapeHtml(s.body)} <strong>${ltr(newEmail)}</strong></p>${paragraph(s.warning)}`,
    textLines: [t.greeting(userName), `${s.body} ${newEmail}`, s.warning],
  });
};

/**
 * Small HTML page returned when an API-hosted email link is opened in a browser (used when
 * FRONTEND_URL is not set). `kind`: emailConfirmed | emailUpdated | linkInvalid.
 */
export const statusPage = ({ kind, lang = 'en' }) => {
  const t = strings(lang);
  const [title, text] = t.pages[kind];
  const success = kind !== 'linkInvalid';
  return `<!DOCTYPE html>
<html lang="${lang}" dir="${t.dir}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)} · ${escapeHtml(app())}</title></head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f5f1f2;font-family:Segoe UI,Tahoma,Arial,sans-serif;">
  <main style="max-width:420px;margin:24px;padding:32px;background:#fff;border-radius:16px;text-align:center;box-shadow:0 8px 24px rgba(99,14,43,.08);">
    <div style="font-size:48px;line-height:1;margin-bottom:12px;color:${success ? '#1f7a4d' : BRAND_COLOR};">${success ? '&#10003;' : '&#9888;'}</div>
    <h1 style="margin:0 0 8px;font-size:22px;color:${BRAND_COLOR};">${escapeHtml(title)}</h1>
    <p style="margin:0;color:#444;">${escapeHtml(text)}</p>
    <p style="margin:24px 0 0;font-size:13px;color:#888;">${escapeHtml(t.pages.close(app()))}</p>
  </main>
</body>
</html>`;
};
