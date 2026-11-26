export type Role = 'ADMIN' | 'MANAGER' | 'SALES_REP';
export type LeadStatus = 'NEW' | 'QUALIFIED' | 'CONVERTED' | 'DISQUALIFIED';
export type OpportunityStatus = 'OPEN' | 'WON' | 'LOST';

export type Team = { id: string; name: string; manager?: User | null; members?: User[] };
export type User = { id: string; email: string; name: string; role: Role; team?: Team | null };
export type PipelineStage = { id: string; name: string; position: number; probability: number; isWon: boolean; isLost: boolean };
export type Company = { id: string; name: string; website?: string | null; phone?: string | null; industry?: string | null; contacts?: Contact[]; _count?: { leads: number; opportunities: number }; updatedAt?: string };
export type Contact = { id: string; firstName: string; lastName: string; email?: string | null; phone?: string | null; jobTitle?: string | null; company?: Company | null; companyId?: string | null; updatedAt?: string };
export type Lead = { id: string; title: string; firstName?: string | null; lastName?: string | null; email?: string | null; phone?: string | null; source?: string | null; estimatedValue?: string | number | null; status: LeadStatus; owner?: User | null; company?: Company | null; companyId?: string | null; ownerId?: string | null; createdAt: string };
export type Opportunity = { id: string; title: string; amount?: string | number | null; probability: number; status: OpportunityStatus; stageId: string; stage: PipelineStage; owner?: User | null; company?: Company | null; sourceLead?: Lead | null; lossReason?: string | null; closeDate?: string | null; contactName?: string | null; contactEmail?: string | null; contactPhone?: string | null; activities?: Activity[]; updatedAt: string };
export type Activity = { id: string; type: 'CALL' | 'EMAIL' | 'MEETING' | 'TASK' | 'DOCUMENT'; subject: string; description?: string | null; dueAt: string; status: 'PLANNED' | 'DONE' | 'CANCELLED'; assignee?: User | null; lead?: Lead | null; opportunity?: Opportunity | null };
export type CalendarEvent = { id: string; title: string; startAt: string; endAt: string; allDay: boolean; participants: string[]; location?: string | null; videoUrl?: string | null; visibility: 'PRIVATE' | 'PUBLIC'; notes?: string | null; status: 'SCHEDULED' | 'CANCELLED'; opportunityId?: string | null; opportunity?: Opportunity | null; activityId: string; activity?: Activity; createdBy?: Pick<User, 'id' | 'name' | 'email'> };
export type OpportunityLog = { id: string; action: string; message: string; createdAt: string; actor?: User | null; metadata?: { changes?: Array<{ field: string; from: string; to: string }> } | null };
export type Dashboard = { openPipelineValue: number; openOpportunities: number; wonValue: number; overdueActivities: number; leadCounts: Partial<Record<LeadStatus, number>>; upcomingActivities: Activity[]; stages: Array<PipelineStage & { count: number }> };
