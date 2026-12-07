const { Resend } = require('resend');
const { URL } = require('url');
const logger = require('./logger');

const { getEmailConfig, getResetOrigin } = require('../config/email');

const safeProviderValue = (value) => typeof value === 'string' && /^[a-z0-9_-]{1,100}$/i.test(value) ? value : undefined;

const callResend = async (event, operation) => {
  const { key } = getEmailConfig();
  if (!key) return { configured: false };
  try {
    const result = await operation(new Resend(key));
    const metadata = {
      name: safeProviderValue(result.error?.name),
      statusCode: Number.isInteger(result.error?.statusCode) ? result.error.statusCode : undefined,
      providerRequestId: safeProviderValue(result.headers?.['x-request-id'] || result.headers?.['request-id'])
    };
    if (result.error) logger.warn(event, metadata);
    return { data: result.data, ...metadata };
  } catch (error) {
    logger.warn(event, { name: safeProviderValue(error.name) });
    return {};
  }
};

const sendEmail = async ({ to, subject, html }) => {
  if (process.env.NODE_ENV === 'test') return true;
  const { from } = getEmailConfig();
  if (!from) return false;
  const result = await callResend('email.provider_rejected', resend => resend.emails.send(
    { from, to, subject, html }, { signal: globalThis.AbortSignal.timeout(8000) }
  ));
  return Boolean(result.data?.id);
};

const sendPasswordResetEmail = async (email, token) => {
  const origin = getResetOrigin();
  if (!origin) return false;
  const url = new URL(`/reset-password/${encodeURIComponent(token)}`, origin);
  return sendEmail({ to: email, subject: 'Reset your Harglim Publishers password',
    html: `<p><a href="${url.href}">Reset your password</a>. This link expires in 10 minutes.</p><p>You can ignore this message if you did not request a password reset.</p>` });
};

const sendWelcomeEmail = async (user) => {
  const subject = 'Welcome to Harglim Publishers!';
  const html = `
    <h1>Welcome, ${user.name}!</h1>
    <p>Thank you for joining Harglim Publishers. We are excited to have you on board.</p>
    <p>You can now browse our vast collection of books, or if you're an author, you can submit your manuscripts for publishing.</p>
    <br/>
    <p>Best Regards,</p>
    <p>The Harglim Team</p>
  `;
  return sendEmail({ to: user.email, subject, html });
};

const sendOrderConfirmation = async (user, order) => {
  const subject = `Order Confirmation: ${order.orderNumber}`;
  const html = `
    <h1>Thank you for your order, ${user.name}!</h1>
    <p>We have received your order <strong>${order.orderNumber}</strong>.</p>
    <p><strong>Total Amount:</strong> ₹${order.totalPrice}</p>
    <p>We will notify you once your order is processed and shipped.</p>
    <br/>
    <p>Best Regards,</p>
    <p>The Harglim Team</p>
  `;
  return sendEmail({ to: user.email, subject, html });
};

const sendPublishRequestUpdate = async (user, request, status) => {
  const subject = `Publish Request Update: ${request.title}`;
  const html = `
    <h1>Hello ${user.name},</h1>
    <p>The status of your publish request for <strong>"${request.title}"</strong> has been updated to: <strong>${status.toUpperCase()}</strong>.</p>
    <p>Log in to your author dashboard for more details.</p>
    <br/>
    <p>Best Regards,</p>
    <p>The Harglim Team</p>
  `;
  return sendEmail({ to: user.email, subject, html });
};

const sendAuthorInviteEmail = async ({ id, recipient, from, origin }, token) => {
  if (!from || !origin) return { configured: false };
  const inviteUrl = new URL(`/reset-password/${encodeURIComponent(token)}`, origin).href;
  const subject = 'Set up your Harglim author account';
  const html = `
    <h1>Welcome to Harglim Publishers</h1>
    <p>An administrator created an author account for you at Harglim Publishers.</p>
    <p><a href="${inviteUrl}">Set your password</a> to activate your login. This link expires in 7 days.</p>
    <p>If you did not expect this invitation, you can ignore this email.</p>
  `;
  return callResend('email.invite_send_failed', resend => resend.emails.send(
    { from, to: recipient, subject, html }, { idempotencyKey: `author-invite/${id}`, signal: globalThis.AbortSignal.timeout(8000) }
  ));
};

const getInviteDelivery = (id) => callResend('email.invite_delivery_lookup_failed', resend => resend.get(
  `/emails/${encodeURIComponent(id)}`, { signal: globalThis.AbortSignal.timeout(8000) }
));

module.exports = {
  sendEmail,
  sendWelcomeEmail,
  sendOrderConfirmation,
  sendPublishRequestUpdate,
  sendPasswordResetEmail,
  sendAuthorInviteEmail,
  getInviteDelivery
};
