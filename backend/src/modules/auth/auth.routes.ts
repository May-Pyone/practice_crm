import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { Prisma, UserRole } from '@prisma/client';
import { env } from '../../config/env.js';
import { AppError } from '../../shared/AppError.js';
import { prisma } from '../../shared/prisma.js';
import { requireAuth } from './auth.middleware.js';

export const authRouter = Router();

const emailSchema = z.string().trim().email().transform((value) => value.toLowerCase());

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1)
});

const initialAdminSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: emailSchema,
  password: z.string().min(8).max(128)
});

function publicUser(user: { id: string; email: string; name: string; role: string; team?: { id: string; name: string } | null }) {
  return { id: user.id, email: user.email, name: user.name, role: user.role, team: user.team ?? null };
}

function createLoginResponse(user: { id: string; email: string; name: string; role: string; team?: { id: string; name: string } | null }) {
  const token = jwt.sign({ email: user.email, role: user.role }, env.jwtSecret, {
    subject: user.id,
    expiresIn: '8h'
  });
  return { token, user: publicUser(user) };
}

authRouter.get('/setup-status', async (_request, response) => {
  const userCount = await prisma.user.count();
  response.json({ setupRequired: userCount === 0 });
});

authRouter.post('/setup', async (request, response) => {
  const input = initialAdminSchema.parse(request.body);

  try {
    const user = await prisma.$transaction(async (transaction) => {
      const userCount = await transaction.user.count();
      if (userCount > 0) throw new AppError(403, 'Initial setup has already been completed');

      return transaction.user.create({
        data: {
          name: input.name,
          email: input.email,
          passwordHash: await bcrypt.hash(input.password, 12),
          role: UserRole.ADMIN
        }
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    response.status(201).json(createLoginResponse(user));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      throw new AppError(409, 'Initial setup was completed by another request. Please sign in.');
    }
    throw error;
  }
});

authRouter.post('/login', async (request, response) => {
  const { email, password } = loginSchema.parse(request.body);
  const user = await prisma.user.findUnique({ where: { email }, include: { team: true } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new AppError(401, 'Incorrect email or password');
  }

  response.json(createLoginResponse(user));
});

authRouter.get('/me', requireAuth, async (request, response) => {
  const user = await prisma.user.findUnique({ where: { id: request.user!.id }, include: { team: true } });
  if (!user) throw new AppError(401, 'User account no longer exists');
  response.json(publicUser(user));
});
