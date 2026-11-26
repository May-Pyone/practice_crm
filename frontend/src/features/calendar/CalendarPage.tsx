import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { apiGet, apiPatch, apiPost } from '../../api/client';
import type { CalendarEvent } from '../../types/crm';

const hours = Array.from({ length: 11 }, (_value, index) => index + 8);
const pad = (value: number) => String(value).padStart(2, '0');
const dateKey = (value: Date) => `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
const datetimeInput = (value: string) => {
  const date = new Date(value);
  return `${dateKey(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};
const dayLabel = (value: Date) => new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(value);
const hourLabel = (hour: number) => new Intl.DateTimeFormat('en-US', { hour: 'numeric' }).format(new Date(2026, 0, 1, hour));

type EventDraft = { title: string; startAt: string; endAt: string; allDay: boolean; participants: string; location: string; videoUrl: string; visibility: 'PRIVATE' | 'PUBLIC'; notes: string };
type CreatedCalendarEvent = CalendarEvent & { invitationDelivery?: 'SENT' | 'NOT_CONFIGURED' | 'NO_PARTICIPANTS' | 'FAILED' };

export function CalendarPage() {
  const client = useQueryClient();
  const [searchParams] = useSearchParams();
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [draft, setDraft] = useState<EventDraft | null>(null);
  const [invitationMessage, setInvitationMessage] = useState<string | null>(null);
  const relatedOpportunityId = searchParams.get('opportunityId') ?? '';
  const relatedOpportunityName = searchParams.get('opportunityName') ?? '';
  const dayStart = useMemo(() => new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate()), [selectedDate]);
  const dayEnd = useMemo(() => new Date(dayStart.getFullYear(), dayStart.getMonth(), dayStart.getDate() + 1), [dayStart]);
  const { data: events = [] } = useQuery({ queryKey: ['calendar-events', dateKey(selectedDate)], queryFn: () => apiGet<CalendarEvent[]>(`/calendar/events?from=${encodeURIComponent(dayStart.toISOString())}&to=${encodeURIComponent(dayEnd.toISOString())}`) });
  const refresh = () => {
    client.invalidateQueries({ queryKey: ['calendar-events'] });
    client.invalidateQueries({ queryKey: ['opportunities'] });
    client.invalidateQueries({ queryKey: ['activities'] });
    client.invalidateQueries({ queryKey: ['dashboard'] });
  };
  const createEvent = useMutation({ mutationFn: (body: unknown) => apiPost<CreatedCalendarEvent>('/calendar/events', body), onSuccess: (event) => { const messages = { SENT: 'Meeting saved and invitation emails sent.', NOT_CONFIGURED: 'Meeting saved, but invitation emails were not sent because Gmail is not configured.', FAILED: 'Meeting saved, but the invitation email could not be sent. Check the Gmail settings and try again.', NO_PARTICIPANTS: '' }; setInvitationMessage(event.invitationDelivery ? messages[event.invitationDelivery] : null); refresh(); closeEventModal(); } });
  const updateEvent = useMutation({ mutationFn: ({ id, body }: { id: string; body: unknown }) => apiPatch<CalendarEvent>(`/calendar/events/${id}`, body), onSuccess: () => { refresh(); closeEventModal(); } });

  const scheduledEvents = events.filter((event) => event.status === 'SCHEDULED');
  const allDayEvents = scheduledEvents.filter((event) => event.allDay);
  const eventAtHour = (hour: number) => scheduledEvents.filter((event) => !event.allDay && new Date(event.startAt).getHours() === hour);

  function setDay(offset: number) { setSelectedDate((current) => new Date(current.getFullYear(), current.getMonth(), current.getDate() + offset)); }
  function openNewEvent(hour: number) {
    const start = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate(), hour, 0);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    setEditingEvent(null);
    setDraft({ title: relatedOpportunityName || '', startAt: datetimeInput(start.toISOString()), endAt: datetimeInput(end.toISOString()), allDay: false, participants: '', location: '', videoUrl: '', visibility: 'PRIVATE', notes: '' });
  }
  function openExistingEvent(event: CalendarEvent) {
    setEditingEvent(event);
    setDraft({ title: event.title, startAt: datetimeInput(event.startAt), endAt: datetimeInput(event.endAt), allDay: event.allDay, participants: event.participants.join(', '), location: event.location ?? '', videoUrl: event.videoUrl ?? '', visibility: event.visibility, notes: event.notes ?? '' });
  }
  function closeEventModal() { setEditingEvent(null); setDraft(null); }
  function updateDraft<Key extends keyof EventDraft>(key: Key, value: EventDraft[Key]) { setDraft((current) => current ? { ...current, [key]: value } : current); }
  function eventPayload() {
    if (!draft) return null;
    return { title: draft.title, startAt: new Date(draft.startAt).toISOString(), endAt: new Date(draft.endAt).toISOString(), allDay: draft.allDay, participants: draft.participants.split(',').map((value) => value.trim()).filter(Boolean), location: draft.location || null, videoUrl: draft.videoUrl || null, visibility: draft.visibility, notes: draft.notes || null, opportunityId: (editingEvent?.opportunityId ?? relatedOpportunityId) || null };
  }
  function saveEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = eventPayload();
    if (!body) return;
    if (editingEvent) updateEvent.mutate({ id: editingEvent.id, body });
    else createEvent.mutate(body);
  }
  function cancelEvent() { if (editingEvent) updateEvent.mutate({ id: editingEvent.id, body: { status: 'CANCELLED' } }); }

  return <>
    <div className="page-heading calendar-heading"><div><p className="eyebrow">Schedule</p><h1>Calendar</h1><p>{relatedOpportunityName ? `Scheduling a meeting for ${relatedOpportunityName}. Choose a time slot.` : 'Choose a time slot to create or manage meetings.'}</p></div></div>
    {invitationMessage && <p className={invitationMessage.startsWith('Meeting saved and') ? 'form-success' : 'hint'}>{invitationMessage}</p>}
    <section className="calendar-panel">
      <div className="calendar-toolbar"><div className="calendar-navigation"><button className="secondary-button" onClick={() => setDay(-1)}>←</button><button className="secondary-button" onClick={() => setSelectedDate(new Date())}>Today</button><button className="secondary-button" onClick={() => setDay(1)}>→</button></div><label className="calendar-date-picker"><span>{dayLabel(selectedDate)}</span><input type="date" value={dateKey(selectedDate)} onChange={(event) => setSelectedDate(new Date(`${event.target.value}T00:00:00`))} /></label></div>
      {allDayEvents.length > 0 && <div className="calendar-all-day"><span>All day</span><div>{allDayEvents.map((event) => <button key={event.id} type="button" onClick={() => openExistingEvent(event)}>{event.title}</button>)}</div></div>}
      <div className="calendar-day-grid">{hours.map((hour) => <div className="calendar-time-slot" key={hour}><span>{hourLabel(hour)}</span><button type="button" className="calendar-slot-area" onClick={() => openNewEvent(hour)} aria-label={`Create meeting at ${hourLabel(hour)}`}>{eventAtHour(hour).map((event) => <span key={event.id} className="calendar-event" onClick={(click) => { click.stopPropagation(); openExistingEvent(event); }}><strong>{event.title}</strong><small>{new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date(event.startAt))}</small></span>)}</button></div>)}</div>
    </section>
    {draft && <div className="modal-backdrop" onMouseDown={closeEventModal}><form className="form-card compact-form modal-card calendar-event-modal" role="dialog" aria-modal="true" aria-labelledby="calendar-event-title" onMouseDown={(event) => event.stopPropagation()} onSubmit={saveEvent}><div className="modal-heading"><div><h2 id="calendar-event-title">{editingEvent ? 'Edit event' : 'New event'}</h2>{(editingEvent?.opportunity?.title || relatedOpportunityName) && <p className="modal-context">Related to: <strong>{editingEvent?.opportunity?.title ?? relatedOpportunityName}</strong></p>}</div><button className="modal-close" type="button" onClick={closeEventModal} aria-label="Close event form">×</button></div><div className="form-grid"><label className="form-full-width">Meeting title<input value={draft.title} onChange={(event) => updateDraft('title', event.target.value)} autoFocus required /></label><label>Start<input type="datetime-local" value={draft.startAt} onChange={(event) => updateDraft('startAt', event.target.value)} required /></label><label>End<input type="datetime-local" value={draft.endAt} onChange={(event) => updateDraft('endAt', event.target.value)} required /></label><label className="checkbox-label form-full-width"><input type="checkbox" checked={draft.allDay} onChange={(event) => updateDraft('allDay', event.target.checked)} />All day</label><label className="form-full-width">Participants<input value={draft.participants} onChange={(event) => updateDraft('participants', event.target.value)} placeholder="name@example.com, colleague@example.com" /></label><label>Location<input value={draft.location} onChange={(event) => updateDraft('location', event.target.value)} placeholder="Office or video room" /></label><label>Video meeting URL<input type="url" value={draft.videoUrl} onChange={(event) => updateDraft('videoUrl', event.target.value)} placeholder="Optional" /></label><label>Visibility<select value={draft.visibility} onChange={(event) => updateDraft('visibility', event.target.value as EventDraft['visibility'])}><option value="PRIVATE">Private</option><option value="PUBLIC">Public</option></select></label><label className="form-full-width">Notes<textarea rows={3} value={draft.notes} onChange={(event) => updateDraft('notes', event.target.value)} placeholder="Meeting notes" /></label></div>{(createEvent.error || updateEvent.error) && <p className="form-error">{(createEvent.error ?? updateEvent.error)?.message}</p>}<div className="form-actions"><button className="primary-button" disabled={createEvent.isPending || updateEvent.isPending}>{createEvent.isPending || updateEvent.isPending ? 'Saving…' : 'Save'}</button><button type="button" className="secondary-button" onClick={closeEventModal}>Discard</button>{editingEvent && <button type="button" className="danger-button" disabled={updateEvent.isPending} onClick={cancelEvent}>Cancel meeting</button>}</div></form></div>}
  </>;
}
