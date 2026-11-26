import { Router } from 'express';
import { OpportunityStatus } from '@prisma/client';
import { requireAuth } from '../auth/auth.middleware.js';
import { prisma } from '../../shared/prisma.js';

export const reportsRouter = Router();
reportsRouter.use(requireAuth);

reportsRouter.get('/dashboard', async (_request, response) => {
  const now = new Date();
  const [openOpportunities, wonOpportunities, leadCounts, overdueActivities, upcomingActivities, stages] = await Promise.all([
    prisma.opportunity.findMany({ where: { status: OpportunityStatus.OPEN }, select: { amount: true } }),
    prisma.opportunity.findMany({ where: { status: OpportunityStatus.WON }, select: { amount: true, updatedAt: true } }),
    prisma.lead.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.activity.count({ where: { status: 'PLANNED', dueAt: { lt: now } } }),
    prisma.activity.findMany({ where: { status: 'PLANNED' }, include: { lead: true, opportunity: true }, take: 6, orderBy: { dueAt: 'asc' } }),
    prisma.pipelineStage.findMany({ include: { _count: { select: { opportunities: { where: { status: OpportunityStatus.OPEN } } } } }, orderBy: { position: 'asc' } })
  ]);
  const sum = (items: { amount: unknown }[]) => items.reduce((total, item) => total + Number(item.amount ?? 0), 0);
  response.json({
    openPipelineValue: sum(openOpportunities),
    openOpportunities: openOpportunities.length,
    wonValue: sum(wonOpportunities),
    overdueActivities,
    leadCounts: Object.fromEntries(leadCounts.map((item) => [item.status, item._count._all])),
    upcomingActivities,
    stages: stages.map((stage) => ({ id: stage.id, name: stage.name, probability: stage.probability, count: stage._count.opportunities }))
  });
});

