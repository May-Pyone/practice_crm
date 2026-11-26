import { Router } from 'express';
import { ActivityStatus, ActivityType, CalendarEventStatus } from '@prisma/client';
import { z } from 'zod';
import { requireAuth } from '../auth/auth.middleware.js';
import { prisma } from '../../shared/prisma.js';

export const activitiesRouter = Router();
activitiesRouter.use(requireAuth);

const activitySchema = z.object({
  type: z.nativeEnum(ActivityType),
  subject: z.string().min(2),
  description: z.string().optional().nullable(),
  dueAt: z.coerce.date(),
  assigneeId: z.string().uuid().optional().nullable(),
  leadId: z.string().uuid().optional().nullable(),
  opportunityId: z.string().uuid().optional().nullable(),
  status: z.nativeEnum(ActivityStatus).optional()
});

activitiesRouter.get('/', async (request, response) => {
  const includeDone = request.query.includeDone === 'true';
  response.json(await prisma.activity.findMany({
    where: includeDone ? {} : { status: ActivityStatus.PLANNED },
    include: { assignee: true, lead: true, opportunity: true },
    orderBy: { dueAt: 'asc' }
  }));
});

activitiesRouter.post('/', async (request, response) => {
  const input = activitySchema.parse(request.body);
  const activity = await prisma.activity.create({ data: { ...input, assigneeId: input.assigneeId ?? request.user!.id, leadId: input.leadId ?? null, opportunityId: input.opportunityId ?? null } });
  if (activity.opportunityId) await prisma.opportunityLog.create({ data: { action: 'ACTIVITY_CREATED', message: `Added ${activity.type.toLowerCase()}: ${activity.subject}`, opportunityId: activity.opportunityId, actorId: request.user!.id } });
  response.status(201).json(activity);
});

activitiesRouter.patch('/:id', async (request, response) => {
  const input = activitySchema.partial().parse(request.body);
  const existing = await prisma.activity.findUnique({ where: { id: request.params.id }, include: { calendarEvent: true } });
  if (!existing) return response.status(404).json({ message: 'Activity not found' });
  const activity = await prisma.$transaction(async (transaction) => {
    const updatedActivity = await transaction.activity.update({
      where: { id: request.params.id },
      data: { ...input, ...(input.status === ActivityStatus.DONE ? { completedAt: new Date() } : {}) },
      include: { assignee: true, lead: true, opportunity: true }
    });
    if (existing.calendarEvent) {
      const nextStartAt = input.dueAt ?? existing.calendarEvent.startAt;
      const duration = existing.calendarEvent.endAt.getTime() - existing.calendarEvent.startAt.getTime();
      await transaction.calendarEvent.update({
        where: { id: existing.calendarEvent.id },
        data: {
          ...(input.subject !== undefined ? { title: input.subject } : {}),
          ...(input.description !== undefined ? { notes: input.description } : {}),
          ...(input.dueAt !== undefined ? { startAt: nextStartAt, endAt: new Date(nextStartAt.getTime() + duration) } : {}),
          ...(input.opportunityId !== undefined ? { opportunityId: input.opportunityId } : {}),
          ...(input.status === ActivityStatus.CANCELLED ? { status: CalendarEventStatus.CANCELLED } : {}),
        },
      });
    }
    return updatedActivity;
  });
  if (activity.opportunityId && input.status === ActivityStatus.DONE && existing?.status !== ActivityStatus.DONE) await prisma.opportunityLog.create({ data: { action: 'ACTIVITY_COMPLETED', message: `Completed ${activity.type.toLowerCase()}: ${activity.subject}`, opportunityId: activity.opportunityId, actorId: request.user!.id } });
  response.json(activity);
});
