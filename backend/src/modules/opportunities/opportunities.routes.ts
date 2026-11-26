import { Router } from 'express';
import { OpportunityStatus } from '@prisma/client';
import { z } from 'zod';
import { requireAuth } from '../auth/auth.middleware.js';
import { AppError } from '../../shared/AppError.js';
import { prisma } from '../../shared/prisma.js';

export const opportunitiesRouter = Router();
opportunitiesRouter.use(requireAuth);

const opportunitySchema = z.object({
  title: z.string().min(2),
  amount: z.coerce.number().nonnegative().optional().nullable(),
  probability: z.coerce.number().int().min(0).max(100).optional(),
  closeDate: z.coerce.date().optional().nullable(),
  stageId: z.string().uuid(),
  ownerId: z.string().uuid().optional().nullable(),
  companyId: z.string().uuid().optional().nullable(),
  contactId: z.string().uuid().optional().nullable(),
  contactName: z.string().trim().max(120).optional().nullable(),
  contactEmail: z.string().email().optional().or(z.literal('')).transform((value) => value || null),
  contactPhone: z.string().max(50).optional().nullable(),
  status: z.nativeEnum(OpportunityStatus).optional(),
  lossReason: z.string().optional().nullable()
});

const opportunityInclude = { stage: true, owner: true, company: true, contacts: true, activities: { orderBy: { dueAt: 'asc' as const } }, sourceLead: true };

const statusLabel = (status: OpportunityStatus) => status === OpportunityStatus.OPEN ? 'Pending' : status === OpportunityStatus.WON ? 'Won' : 'Lost';
const displayValue = (value: unknown) => value === null || value === undefined || value === '' ? '—' : String(value);
const change = (field: string, from: unknown, to: unknown) => ({ field, from: displayValue(from), to: displayValue(to) });

opportunitiesRouter.get('/', async (_request, response) => {
  response.json(await prisma.opportunity.findMany({ include: opportunityInclude, orderBy: { updatedAt: 'desc' } }));
});

opportunitiesRouter.post('/', async (request, response) => {
  const input = opportunitySchema.parse(request.body);
  const { contactId, ...opportunityData } = input;
  const opportunity = await prisma.opportunity.create({
    data: {
      ...opportunityData,
      ownerId: input.ownerId ?? request.user!.id,
      companyId: input.companyId ?? null,
      ...(contactId ? { contacts: { connect: { id: contactId } } } : {}),
    },
    include: opportunityInclude,
  });
  await prisma.opportunityLog.create({ data: { action: 'CREATED', message: 'Lead/Opportunity created', opportunityId: opportunity.id, actorId: request.user!.id } });
  response.status(201).json(opportunity);
});

opportunitiesRouter.get('/:id', async (request, response) => {
  const opportunity = await prisma.opportunity.findUnique({ where: { id: request.params.id }, include: opportunityInclude });
  if (!opportunity) throw new AppError(404, 'Opportunity not found');
  response.json(opportunity);
});

opportunitiesRouter.get('/:id/logs', async (request, response) => {
  const opportunity = await prisma.opportunity.findUnique({ where: { id: request.params.id }, select: { id: true } });
  if (!opportunity) throw new AppError(404, 'Opportunity not found');
  response.json(await prisma.opportunityLog.findMany({ where: { opportunityId: opportunity.id }, include: { actor: true }, orderBy: { createdAt: 'desc' } }));
});

opportunitiesRouter.patch('/:id', async (request, response) => {
  const input = opportunitySchema.partial().parse(request.body);
  const { contactId, ...opportunityData } = input;
  const existing = await prisma.opportunity.findUnique({ where: { id: request.params.id }, include: { stage: true, owner: true, contacts: true } });
  if (!existing) throw new AppError(404, 'Opportunity not found');
  const stage = opportunityData.stageId ? await prisma.pipelineStage.findUnique({ where: { id: opportunityData.stageId } }) : null;
  const status = stage?.isWon ? OpportunityStatus.WON : stage?.isLost ? OpportunityStatus.LOST : input.status;
  const opportunity = await prisma.opportunity.update({
    where: { id: request.params.id },
    data: {
      ...opportunityData,
      ...(contactId !== undefined ? { contacts: { set: contactId ? [{ id: contactId }] : [] } } : {}),
      ...(stage ? { probability: stage.probability, status: status ?? OpportunityStatus.OPEN } : {}),
    },
    include: opportunityInclude
  });
  const stageChanged = stage && stage.id !== existing.stageId;
  if (stageChanged) {
    const wonOrLost = opportunity.status === OpportunityStatus.WON || opportunity.status === OpportunityStatus.LOST;
    const stageChanges = [change('Stage', existing.stage.name, stage.name)];
    if (statusLabel(existing.status) !== statusLabel(opportunity.status)) stageChanges.push(change('Won/Lost', statusLabel(existing.status), statusLabel(opportunity.status)));
    await prisma.opportunityLog.create({ data: {
      action: wonOrLost ? opportunity.status : 'STAGE_CHANGED',
      message: opportunity.status === OpportunityStatus.WON ? 'Opportunity won' : opportunity.status === OpportunityStatus.LOST ? 'Opportunity lost' : 'Stage changed',
      metadata: { changes: stageChanges },
      opportunityId: opportunity.id,
      actorId: request.user!.id,
    } });
  } else {
    const changes = [] as Array<{ field: string; from: string; to: string }>;
    if (opportunityData.title !== undefined && opportunityData.title !== existing.title) changes.push(change('Opportunity', existing.title, opportunityData.title));
    if (opportunityData.amount !== undefined && Number(opportunityData.amount ?? 0) !== Number(existing.amount ?? 0)) changes.push(change('Expected Revenue', existing.amount, opportunityData.amount));
    if (opportunityData.probability !== undefined && opportunityData.probability !== existing.probability) changes.push(change('Probability', `${existing.probability}%`, `${opportunityData.probability}%`));
    if (opportunityData.closeDate !== undefined && displayValue(existing.closeDate?.toISOString().slice(0, 10)) !== displayValue(opportunityData.closeDate instanceof Date ? opportunityData.closeDate.toISOString().slice(0, 10) : opportunityData.closeDate)) changes.push(change('Expected Close Date', existing.closeDate?.toISOString().slice(0, 10), opportunityData.closeDate instanceof Date ? opportunityData.closeDate.toISOString().slice(0, 10) : opportunityData.closeDate));
    if (opportunityData.contactName !== undefined && opportunityData.contactName !== existing.contactName) changes.push(change('Contact Name', existing.contactName, opportunityData.contactName));
    if (opportunityData.contactEmail !== undefined && opportunityData.contactEmail !== existing.contactEmail) changes.push(change('Contact Email', existing.contactEmail, opportunityData.contactEmail));
    if (opportunityData.contactPhone !== undefined && opportunityData.contactPhone !== existing.contactPhone) changes.push(change('Contact Phone', existing.contactPhone, opportunityData.contactPhone));
    if (opportunityData.lossReason !== undefined && opportunityData.lossReason !== existing.lossReason) changes.push(change('Loss Reason', existing.lossReason, opportunityData.lossReason));
    if (opportunityData.ownerId !== undefined && opportunityData.ownerId !== existing.ownerId) {
      const nextOwner = opportunityData.ownerId ? await prisma.user.findUnique({ where: { id: opportunityData.ownerId }, select: { name: true } }) : null;
      changes.push(change('Owner', existing.owner?.name, nextOwner?.name));
    }
    if (contactId !== undefined) {
      const nextContact = contactId ? await prisma.contact.findUnique({ where: { id: contactId }, select: { firstName: true, lastName: true } }) : null;
      const currentContact = existing.contacts[0];
      const currentContactName = currentContact ? `${currentContact.firstName} ${currentContact.lastName}` : null;
      const nextContactName = nextContact ? `${nextContact.firstName} ${nextContact.lastName}` : null;
      if (currentContactName !== nextContactName) changes.push(change('Saved Contact', currentContactName, nextContactName));
    }
    if (changes.length) await prisma.opportunityLog.create({ data: { action: 'UPDATED', message: 'Opportunity updated', metadata: { changes }, opportunityId: opportunity.id, actorId: request.user!.id } });
  }
  response.json(opportunity);
});

opportunitiesRouter.delete('/:id', async (request, response) => {
  const opportunity = await prisma.opportunity.findUnique({ where: { id: request.params.id }, select: { id: true } });
  if (!opportunity) throw new AppError(404, 'Opportunity not found');
  await prisma.opportunity.delete({ where: { id: opportunity.id } });
  response.status(204).end();
});

opportunitiesRouter.post('/:id/outcome', async (request, response) => {
  const input = z.object({ status: z.enum(['WON', 'LOST']), lossReason: z.string().optional() }).parse(request.body);
  const existing = await prisma.opportunity.findUnique({ where: { id: request.params.id }, include: { stage: true } });
  if (!existing) throw new AppError(404, 'Opportunity not found');
  const stage = await prisma.pipelineStage.findFirst({ where: input.status === 'WON' ? { isWon: true } : { isLost: true } });
  if (!stage) throw new AppError(400, `Create a ${input.status === 'WON' ? 'won' : 'lost'} stage first`);
  const opportunity = await prisma.opportunity.update({
    where: { id: request.params.id },
    data: { status: input.status, stageId: stage.id, probability: input.status === 'WON' ? 100 : 0, lossReason: input.lossReason ?? null },
    include: opportunityInclude
  });
  const outcomeChanges = [change('Stage', existing.stage.name, stage.name)];
  if (statusLabel(existing.status) !== statusLabel(opportunity.status)) outcomeChanges.push(change('Won/Lost', statusLabel(existing.status), statusLabel(opportunity.status)));
  await prisma.opportunityLog.create({ data: {
    action: input.status,
    message: input.status === 'WON' ? 'Opportunity won' : 'Opportunity lost',
    metadata: { changes: outcomeChanges },
    opportunityId: opportunity.id,
    actorId: request.user!.id,
  } });
  response.json(opportunity);
});
