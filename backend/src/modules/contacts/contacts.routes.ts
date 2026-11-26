import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth/auth.middleware.js';
import { prisma } from '../../shared/prisma.js';
import { AppError } from '../../shared/AppError.js';

export const contactsRouter = Router();
contactsRouter.use(requireAuth);

const companySchema = z.object({ name: z.string().min(2), website: z.string().url().optional().or(z.literal('')).transform((value) => value || null), phone: z.string().optional().nullable(), industry: z.string().optional().nullable() });
const contactSchema = z.object({ firstName: z.string().min(1), lastName: z.string().min(1), email: z.string().email().optional().or(z.literal('')).transform((value) => value || null), phone: z.string().optional().nullable(), jobTitle: z.string().optional().nullable(), companyId: z.string().uuid().optional().nullable() });

contactsRouter.get('/companies', async (_request, response) => {
  response.json(await prisma.company.findMany({ include: { contacts: true, _count: { select: { leads: true, opportunities: true } } }, orderBy: { name: 'asc' } }));
});

contactsRouter.post('/companies', async (request, response) => {
  response.status(201).json(await prisma.company.create({ data: companySchema.parse(request.body) }));
});

contactsRouter.get('/companies/:id', async (request, response) => {
  const company = await prisma.company.findUnique({
    where: { id: request.params.id },
    include: { contacts: true, _count: { select: { leads: true, opportunities: true } } },
  });
  if (!company) throw new AppError(404, 'Company not found');
  response.json(company);
});

contactsRouter.patch('/companies/:id', async (request, response) => {
  const input = companySchema.partial().parse(request.body);
  const existing = await prisma.company.findUnique({ where: { id: request.params.id } });
  if (!existing) throw new AppError(404, 'Company not found');
  response.json(await prisma.company.update({ where: { id: request.params.id }, data: input, include: { contacts: true, _count: { select: { leads: true, opportunities: true } } } }));
});

contactsRouter.get('/contacts', async (_request, response) => {
  response.json(await prisma.contact.findMany({ include: { company: true }, orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }] }));
});

contactsRouter.post('/contacts', async (request, response) => {
  const input = contactSchema.parse(request.body);
  response.status(201).json(await prisma.contact.create({ data: { ...input, companyId: input.companyId ?? null }, include: { company: true } }));
});

contactsRouter.get('/contacts/:id', async (request, response) => {
  const contact = await prisma.contact.findUnique({ where: { id: request.params.id }, include: { company: true } });
  if (!contact) throw new AppError(404, 'Contact not found');
  response.json(contact);
});

contactsRouter.patch('/contacts/:id', async (request, response) => {
  const input = contactSchema.partial().parse(request.body);
  const existing = await prisma.contact.findUnique({ where: { id: request.params.id } });
  if (!existing) throw new AppError(404, 'Contact not found');
  response.json(await prisma.contact.update({ where: { id: request.params.id }, data: input, include: { company: true } }));
});
