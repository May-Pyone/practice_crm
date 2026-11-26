import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { activitiesRouter } from './modules/activities/activities.routes.js';
import { calendarRouter } from './modules/calendar/calendar.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { contactsRouter } from './modules/contacts/contacts.routes.js';
import { leadsRouter } from './modules/leads/leads.routes.js';
import { opportunitiesRouter } from './modules/opportunities/opportunities.routes.js';
import { pipelineStagesRouter } from './modules/pipeline-stages/pipeline-stages.routes.js';
import { reportsRouter } from './modules/reports/reports.routes.js';
import { teamsRouter } from './modules/teams/teams.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { prisma } from './shared/prisma.js';

export const app = express();

app.use(cors({ origin: env.frontendOrigin, credentials: true }));
app.use(express.json());

app.get('/api/health', async (_request, response) => {
  await prisma.$queryRaw`SELECT 1`;
  response.status(200).json({ status: 'ok', service: 'crm-backend' });
});

app.use('/api/auth', authRouter);
app.use('/api/users', usersRouter);
app.use('/api/teams', teamsRouter);
app.use('/api/pipeline-stages', pipelineStagesRouter);
app.use('/api/leads', leadsRouter);
app.use('/api/opportunities', opportunitiesRouter);
app.use('/api', contactsRouter);
app.use('/api/activities', activitiesRouter);
app.use('/api/calendar', calendarRouter);
app.use('/api/reports', reportsRouter);

app.use((_request, response) => {
  response.status(404).json({ message: 'Route not found' });
});

app.use(errorHandler);
