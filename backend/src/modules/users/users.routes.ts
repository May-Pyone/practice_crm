import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { requireAuth, requireRole } from '../auth/auth.middleware.js';
import { prisma } from '../../shared/prisma.js';

export const usersRouter = Router();
usersRouter.use(requireAuth);

const userSchema = z.object({
  name: z.string().min(2),
  email: z.string().email().transform((value) => value.toLowerCase()),
  password: z.string().min(6),
  role: z.nativeEnum(UserRole).default(UserRole.SALES_REP),
  teamId: z.string().uuid().nullable().optional()
});

usersRouter.get('/', async (_request, response) => {
  const users = await prisma.user.findMany({
    include: { team: true },
    orderBy: { name: 'asc' }
  });
  response.json(users.map(({ passwordHash: _passwordHash, ...user }) => user));
});

usersRouter.post('/', requireRole(UserRole.ADMIN), async (request, response) => {
  const input = userSchema.parse(request.body);
  const { password, ...userData } = input;
  const user = await prisma.user.create({
    data: { ...userData, teamId: input.teamId ?? null, passwordHash: await bcrypt.hash(password, 12) },
    include: { team: true }
  });
  const { passwordHash: _passwordHash, ...safeUser } = user;
  response.status(201).json(safeUser);
});
