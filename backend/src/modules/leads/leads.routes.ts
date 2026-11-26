import { Router } from 'express';
import { LeadStatus } from '@prisma/client';
import { z } from 'zod';
import { requireAuth } from '../auth/auth.middleware.js';
import { AppError } from '../../shared/AppError.js';
import { prisma } from '../../shared/prisma.js';

export const leadsRouter = Router();
leadsRouter.use(requireAuth);

const leadSchema = z.object({
  title: z.string().min(2),
  firstName: z.string().optional().nullable(),
  lastName: z.string().optional().nullable(),
  email: z.string().email().optional().or(z.literal('')).transform((value) => value || null),
  phone: z.string().optional().nullable(),
  source: z.string().optional().nullable(),
  estimatedValue: z.coerce.number().nonnegative().optional().nullable(),
  status: z.nativeEnum(LeadStatus).optional(),
  companyId: z.string().uuid().optional().nullable(),
  ownerId: z.string().uuid().optional().nullable()
});

const leadInclude = { owner: true, company: true, activities: { orderBy: { dueAt: 'asc' as const } }, notes: { include: { author: true }, orderBy: { createdAt: 'desc' as const } } };

leadsRouter.get('/', async (request, response) => {
  const query = z.object({ status: z.nativeEnum(LeadStatus).optional(), search: z.string().optional() }).parse(request.query);
  response.json(await prisma.lead.findMany({
    where: {
      ...(query.status ? { status: query.status } : {}),
      ...(query.search ? { OR: [{ title: { contains: query.search, mode: 'insensitive' } }, { email: { contains: query.search, mode: 'insensitive' } }] } : {})
    },
    include: { owner: true, company: true },
    orderBy: { createdAt: 'desc' }
  }));
});

leadsRouter.post('/', async (request, response) => {
  const input = leadSchema.parse(request.body);
  response.status(201).json(await prisma.lead.create({ data: { ...input, ownerId: input.ownerId ?? request.user!.id, companyId: input.companyId ?? null } }));
});

leadsRouter.get('/:id', async (request, response) => {
  const lead = await prisma.lead.findUnique({ where: { id: request.params.id }, include: leadInclude });
  if (!lead) throw new AppError(404, 'Lead not found');
  response.json(lead);
});

leadsRouter.patch('/:id', async (request, response) => {
  const input = leadSchema.partial().parse(request.body);
  response.json(await prisma.lead.update({ where: { id: request.params.id }, data: input }));
});

leadsRouter.post('/:id/convert', async (request, response) => {
  const lead = await prisma.lead.findUnique({ where: { id: request.params.id } });
  if (!lead) throw new AppError(404, 'Lead not found');
  const existingOpportunity = await prisma.opportunity.findUnique({ where: { sourceLeadId: lead.id } });
  if (existingOpportunity) throw new AppError(409, 'This lead has already been converted');
  const stage = await prisma.pipelineStage.findFirst({ where: { isWon: false, isLost: false }, orderBy: { position: 'asc' } });
  if (!stage) throw new AppError(400, 'Create a pipeline stage before converting leads');

  const opportunity = await prisma.$transaction(async (transaction) => {
    const created = await transaction.opportunity.create({
      data: {
        title: lead.title,
        amount: lead.estimatedValue,
        sourceLeadId: lead.id,
        stageId: stage.id,
        probability: stage.probability,
        ownerId: lead.ownerId ?? request.user!.id,
        companyId: lead.companyId
      },
      include: { stage: true, owner: true, company: true }
    });
    await transaction.lead.update({ where: { id: lead.id }, data: { status: LeadStatus.CONVERTED } });
    await transaction.activity.create({
      data: { type: 'TASK', subject: `Follow up on ${lead.title}`, dueAt: new Date(Date.now() + 86_400_000), opportunityId: created.id, assigneeId: created.ownerId }
    });
    return created;
  });
  response.status(201).json(opportunity);
});
