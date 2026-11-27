const { Resend } = require('resend');
const { URL } = require('url');
const logger = require('./logger');

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;

const sendEmail = async ({ to, subject, html }) => {
  try {
    if (process.env.NODE_ENV === 'test') return true;
    if (!resend || !process.env.RESEND_API_KEY) {
      logger.warn('RESEND_API_KEY is not set. Email not sent.');
      return false;
    }

    const result = await resend.emails.send({
      from: process.env.FROM_EMAIL || 'onboarding@resend.dev',
      to,
      subject,
      html,
    });

    if (result.error) throw new Error(result.error.message || 'Email provider rejected the request');
    logger.info('email.sent');
    return true;
  } catch (error) {
    logger.error('email.delivery_failed', { name: error.name });
    return false;
  }
};

const sendPasswordResetEmail = async (email, token) => {
  const origin = process.env.PASSWORD_RESET_FRONTEND_URL || process.env.FRONTEND_URL;
  if (!origin && process.env.NODE_ENV === 'production') return false;
  const url = new URL(`/reset-password/${encodeURIComponent(token)}`, origin || 'http://localhost:3000');
  if (process.env.NODE_ENV === 'production' && url.protocol !== 'https:') return false;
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

const sendAuthorInviteEmail = async (user, token) => {
  const frontendUrl = String(process.env.FRONTEND_URL || '').replace(/\/$/, '');
  const inviteUrl = `${frontendUrl || 'https://harglimpublishers.com'}/reset-password/${encodeURIComponent(token)}`;
  const subject = 'Set up your Harglim author account';
  const html = `
    <h1>Welcome, ${user.name}!</h1>
    <p>An administrator created an author account for you at Harglim Publishers.</p>
    <p><a href="${inviteUrl}">Set your password</a> to activate your login. This link expires in 7 days.</p>
    <p>If you did not expect this invitation, you can ignore this email.</p>
  `;
  return sendEmail({ to: user.email, subject, html });
};

module.exports = {
  sendEmail,
  sendWelcomeEmail,
  sendOrderConfirmation,
  sendPublishRequestUpdate,
  sendPasswordResetEmail,
  sendAuthorInviteEmail
};
