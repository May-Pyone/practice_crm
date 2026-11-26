import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';

type MeetingInvitation = {
  id: string;
  title: string;
  startAt: Date;
  endAt: Date;
  participants: string[];
  location: string | null;
  videoUrl: string | null;
  notes: string | null;
};

export type InvitationDelivery = 'SENT' | 'NOT_CONFIGURED' | 'NO_PARTICIPANTS' | 'FAILED';

function escapeHtml(value: string) {
  return value.replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character] ?? character);
}

function escapeIcs(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

function icsTimestamp(value: Date) {
  return value.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function calendarAttachment(event: MeetingInvitation) {
  const details = [event.notes, event.videoUrl ? `Join meeting: ${event.videoUrl}` : null].filter(Boolean).join('\n\n');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Local CRM//Meeting Invitation//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:REQUEST',
    'BEGIN:VEVENT',
    `UID:${event.id}@local-crm`,
    `DTSTAMP:${icsTimestamp(new Date())}`,
    `DTSTART:${icsTimestamp(event.startAt)}`,
    `DTEND:${icsTimestamp(event.endAt)}`,
    `SUMMARY:${escapeIcs(event.title)}`,
    event.location ? `LOCATION:${escapeIcs(event.location)}` : null,
    event.videoUrl ? `URL:${escapeIcs(event.videoUrl)}` : null,
    details ? `DESCRIPTION:${escapeIcs(details)}` : null,
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean).join('\r\n');
}

export async function sendMeetingInvitations(event: MeetingInvitation): Promise<InvitationDelivery> {
  const recipients = [...new Set(event.participants.map((email) => email.trim().toLowerCase()).filter(Boolean))];
  if (!recipients.length) return 'NO_PARTICIPANTS';
  if (!env.smtp.enabled) {
    console.warn('Meeting invitation was not sent because SMTP is not configured.');
    return 'NOT_CONFIGURED';
  }

  const transport = nodemailer.createTransport({
    host: env.smtp.host!,
    port: env.smtp.port,
    secure: env.smtp.secure,
    auth: { user: env.smtp.user!, pass: env.smtp.password! },
  });
  const meetingDetails = `${event.startAt.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })} UTC to ${event.endAt.toLocaleTimeString('en-US', { timeStyle: 'short', timeZone: 'UTC' })} UTC`;
  const html = `<p>You have been invited to <strong>${escapeHtml(event.title)}</strong>.</p><p><strong>When:</strong> ${escapeHtml(meetingDetails)}${event.location ? `<br /><strong>Location:</strong> ${escapeHtml(event.location)}` : ''}${event.videoUrl ? `<br /><strong>Join meeting:</strong> <a href="${escapeHtml(event.videoUrl)}">${escapeHtml(event.videoUrl)}</a>` : ''}</p>${event.notes ? `<p>${escapeHtml(event.notes).replace(/\n/g, '<br />')}</p>` : ''}<p>A calendar invitation is attached.</p>`;
  const text = [`You have been invited to ${event.title}.`, `When: ${meetingDetails}`, event.location ? `Location: ${event.location}` : null, event.videoUrl ? `Join meeting: ${event.videoUrl}` : null, event.notes ?? null].filter(Boolean).join('\n');

  try {
    await Promise.all(recipients.map((to) => transport.sendMail({
      from: env.smtp.from!,
      to,
      subject: `Meeting invitation: ${event.title}`,
      text,
      html,
      attachments: [{ filename: 'meeting-invitation.ics', content: calendarAttachment(event), contentType: 'text/calendar; charset=utf-8; method=REQUEST' }],
    })));
    return 'SENT';
  } catch (error) {
    console.error('Failed to send meeting invitation.', error);
    return 'FAILED';
  }
}
