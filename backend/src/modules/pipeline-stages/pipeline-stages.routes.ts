import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { requireAuth, requireRole } from '../auth/auth.middleware.js';
import { AppError } from '../../shared/AppError.js';
import { prisma } from '../../shared/prisma.js';

export const pipelineStagesRouter = Router();
pipelineStagesRouter.use(requireAuth);

const stageFields = z.object({
  name: z.string().min(2),
  position: z.coerce.number().int().nonnegative(),
  probability: z.coerce.number().int().min(0).max(100).default(0),
  isWon: z.boolean().default(false),
  isLost: z.boolean().default(false)
});

const stageSchema = stageFields.refine((stage) => !(stage.isWon && stage.isLost), {
  message: 'A pipeline stage cannot be both won and lost',
  path: ['isWon'],
});

const stageUpdateSchema = stageFields.partial()
  .refine((stage) => Object.keys(stage).length > 0, { message: 'Provide at least one stage field to update' })
  .refine((stage) => !(stage.isWon && stage.isLost), { message: 'A pipeline stage cannot be both won and lost', path: ['isWon'] });

pipelineStagesRouter.get('/', async (_request, response) => {
  response.json(await prisma.pipelineStage.findMany({ orderBy: { position: 'asc' } }));
});

pipelineStagesRouter.post('/', requireRole(UserRole.ADMIN, UserRole.MANAGER), async (request, response) => {
  response.status(201).json(await prisma.pipelineStage.create({ data: stageSchema.parse(request.body) }));
});

pipelineStagesRouter.patch('/:id', requireRole(UserRole.ADMIN, UserRole.MANAGER), async (request, response) => {
  const stageId = z.string().uuid().parse(request.params.id);
  const input = stageUpdateSchema.parse(request.body);
  const existing = await prisma.pipelineStage.findUnique({ where: { id: stageId } });
  if (!existing) throw new AppError(404, 'Pipeline stage not found');

  const isWon = input.isWon ?? existing.isWon;
  const isLost = input.isLost ?? existing.isLost;
  if (isWon && isLost) throw new AppError(400, 'A pipeline stage cannot be both won and lost');

  response.json(await prisma.pipelineStage.update({ where: { id: existing.id }, data: input }));
});

pipelineStagesRouter.delete('/:id', requireRole(UserRole.ADMIN, UserRole.MANAGER), async (request, response) => {
  const stageId = z.string().uuid().parse(request.params.id);
  const existing = await prisma.pipelineStage.findUnique({ where: { id: stageId } });
  if (!existing) throw new AppError(404, 'Pipeline stage not found');

  const opportunityCount = await prisma.opportunity.count({ where: { stageId } });
  if (opportunityCount > 0) {
    throw new AppError(409, `Move the ${opportunityCount} ${opportunityCount === 1 ? 'opportunity' : 'opportunities'} out of ${existing.name} before deleting this stage`);
  }

  await prisma.pipelineStage.delete({ where: { id: existing.id } });
  response.status(204).end();
});
