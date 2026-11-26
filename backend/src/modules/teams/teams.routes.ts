import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { requireAuth, requireRole } from '../auth/auth.middleware.js';
import { prisma } from '../../shared/prisma.js';

export const teamsRouter = Router();
teamsRouter.use(requireAuth);

const teamSchema = z.object({ name: z.string().min(2), managerId: z.string().uuid().nullable().optional() });

teamsRouter.get('/', async (_request, response) => {
  response.json(await prisma.team.findMany({ include: { manager: true, members: true }, orderBy: { name: 'asc' } }));
});

teamsRouter.post('/', requireRole(UserRole.ADMIN, UserRole.MANAGER), async (request, response) => {
  const input = teamSchema.parse(request.body);
  response.status(201).json(await prisma.team.create({ data: { ...input, managerId: input.managerId ?? null } }));
});

