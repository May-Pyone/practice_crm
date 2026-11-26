import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { AppError } from '../../shared/AppError.js';
import { prisma } from '../../shared/prisma.js';
import { requireAuth } from './auth.middleware.js';

export const authRouter = Router();

const loginSchema = z.object({
  email: z.string().email().transform((value) => value.toLowerCase()),
  password: z.string().min(1)
});

function publicUser(user: { id: string; email: string; name: string; role: string; team?: { id: string; name: string } | null }) {
  return { id: user.id, email: user.email, name: user.name, role: user.role, team: user.team ?? null };
}

authRouter.post('/login', async (request, response) => {
  const { email, password } = loginSchema.parse(request.body);
  const user = await prisma.user.findUnique({ where: { email }, include: { team: true } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new AppError(401, 'Incorrect email or password');
  }

  const token = jwt.sign({ email: user.email, role: user.role }, env.jwtSecret, {
    subject: user.id,
    expiresIn: '8h'
  });
  response.json({ token, user: publicUser(user) });
});

authRouter.get('/me', requireAuth, async (request, response) => {
  const user = await prisma.user.findUnique({ where: { id: request.user!.id }, include: { team: true } });
  if (!user) throw new AppError(401, 'User account no longer exists');
  response.json(publicUser(user));
});

