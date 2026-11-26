import { ActivityStatus, ActivityType, CalendarEventStatus, CalendarVisibility, Prisma } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth/auth.middleware.js';
import { AppError } from '../../shared/AppError.js';
import { prisma } from '../../shared/prisma.js';
import { sendMeetingInvitations } from './calendar.mailer.js';

export const calendarRouter = Router();
calendarRouter.use(requireAuth);

const nullableText = z.string().trim().max(500).optional().nullable().transform((value) => value || null);
const eventFields = z.object({
  title: z.string().trim().min(2).max(180),
  startAt: z.coerce.date(),
  endAt: z.coerce.date(),
  allDay: z.boolean().optional().default(false),
  participants: z.array(z.string().trim().email().max(180)).optional().default([]),
  location: nullableText,
  videoUrl: z.string().trim().url().optional().nullable().or(z.literal('')).transform((value) => value || null),
  visibility: z.nativeEnum(CalendarVisibility).optional().default(CalendarVisibility.PRIVATE),
  notes: z.string().trim().max(5000).optional().nullable().transform((value) => value || null),
  opportunityId: z.string().uuid().optional().nullable(),
});
const createEventSchema = eventFields;
const updateEventSchema = eventFields.partial().extend({ status: z.nativeEnum(CalendarEventStatus).optional() });

const calendarEventInclude = { opportunity: true, activity: true, createdBy: { select: { id: true, name: true, email: true } } } satisfies Prisma.CalendarEventInclude;

function ensureEndAfterStart(startAt: Date, endAt: Date) {
  if (endAt <= startAt) throw new AppError(400, 'The meeting end time must be after its start time');
}

async function ensureOpportunity(opportunityId?: string | null) {
  if (!opportunityId) return;
  const opportunity = await prisma.opportunity.findUnique({ where: { id: opportunityId }, select: { id: true } });
  if (!opportunity) throw new AppError(404, 'Related opportunity not found');
}

calendarRouter.get('/events', async (request, response) => {
  const from = request.query.from ? new Date(String(request.query.from)) : undefined;
  const to = request.query.to ? new Date(String(request.query.to)) : undefined;
  if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime()))) throw new AppError(400, 'Invalid calendar date range');

  response.json(await prisma.calendarEvent.findMany({
    where: from || to ? { startAt: to ? { lt: to } : undefined, endAt: from ? { gt: from } : undefined } : undefined,
    include: calendarEventInclude,
    orderBy: { startAt: 'asc' },
  }));
});

calendarRouter.post('/events', async (request, response) => {
  const input = createEventSchema.parse(request.body);
  ensureEndAfterStart(input.startAt, input.endAt);
  await ensureOpportunity(input.opportunityId);

  const event = await prisma.$transaction(async (transaction) => {
    const activity = await transaction.activity.create({
      data: {
        type: ActivityType.MEETING,
        subject: input.title,
        description: input.notes,
        dueAt: input.startAt,
        assigneeId: request.user!.id,
        opportunityId: input.opportunityId ?? null,
      },
    });
    const createdEvent = await transaction.calendarEvent.create({
      data: { ...input, opportunityId: input.opportunityId ?? null, activityId: activity.id, createdById: request.user!.id },
      include: calendarEventInclude,
    });
    if (input.opportunityId) await transaction.opportunityLog.create({ data: { action: 'MEETING_SCHEDULED', message: `Meeting scheduled: ${input.title}`, opportunityId: input.opportunityId, actorId: request.user!.id } });
    return createdEvent;
  });
  const invitationDelivery = await sendMeetingInvitations(event);
  response.status(201).json({ ...event, invitationDelivery });
});

calendarRouter.patch('/events/:id', async (request, response) => {
  const input = updateEventSchema.parse(request.body);
  const existing = await prisma.calendarEvent.findUnique({ where: { id: request.params.id }, include: { activity: true } });
  if (!existing) throw new AppError(404, 'Calendar event not found');

  const startAt = input.startAt ?? existing.startAt;
  const endAt = input.endAt ?? existing.endAt;
  ensureEndAfterStart(startAt, endAt);
  if (input.opportunityId !== undefined) await ensureOpportunity(input.opportunityId);

  const event = await prisma.$transaction(async (transaction) => {
    const status = input.status ?? existing.status;
    const opportunityId = input.opportunityId === undefined ? existing.opportunityId : input.opportunityId;
    const title = input.title ?? existing.title;
    const notes = input.notes === undefined ? existing.notes : input.notes;
    await transaction.activity.update({
      where: { id: existing.activityId },
      data: {
        subject: title,
        description: notes,
        dueAt: startAt,
        opportunityId: opportunityId ?? null,
        status: status === CalendarEventStatus.CANCELLED ? ActivityStatus.CANCELLED : existing.activity.status,
      },
    });
    const updatedEvent = await transaction.calendarEvent.update({
      where: { id: existing.id },
      data: { ...input, startAt, endAt, opportunityId: opportunityId ?? null },
      include: calendarEventInclude,
    });
    if (opportunityId && input.status === CalendarEventStatus.CANCELLED && existing.status !== CalendarEventStatus.CANCELLED) await transaction.opportunityLog.create({ data: { action: 'MEETING_CANCELLED', message: `Meeting cancelled: ${title}`, opportunityId, actorId: request.user!.id } });
    else if (opportunityId && (input.startAt || input.endAt)) await transaction.opportunityLog.create({ data: { action: 'MEETING_RESCHEDULED', message: `Meeting rescheduled: ${title}`, opportunityId, actorId: request.user!.id } });
    return updatedEvent;
  });
  response.json(event);
});
