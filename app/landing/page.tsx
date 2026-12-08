"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { IUser } from "@/types/user";
import Navbar from "@/components/Navbar";
import OfficeMasthead from "@/components/OfficeMasthead";
import OfficeDialog from "@/components/OfficeDialog";
import { dispatchGateway, GATEWAY_OPCODES } from "@/lib/gatewayClient";
import {
  isAuthorizedForEventProposal,
  isDeanOrSuperAdmin,
  isSocietyLeadUser,
} from "@/lib/eventProposalPresets";

interface CalendarEvent {
  id: string;
  name: string;
  society: string;
  date: string; // YYYY-MM-DD
  endDate?: string;
  dateDisplay?: string;
  time: string;
  venue: string;
  category: "approved" | "previous" | "in_review";
  statusLabel: string;
  budget?: string;
  mode: "OFFLINE" | "ONLINE" | "HYBRID";
  summary?: string;
  subEvents?: Array<{ name: string; dayLabel?: string; date?: string; timings?: string; description?: string }>;
}

function mapProposalToCalendarEvent(p: any): CalendarEvent {
  const todayIso = new Date().toISOString().slice(0, 10);
  const startDate =
    typeof p.startDate === "string" && p.startDate.trim()
      ? p.startDate.trim()
      : p.createdAt
      ? String(p.createdAt).slice(0, 10)
      : todayIso;
  const endDate =
    typeof p.endDate === "string" && p.endDate.trim() ? p.endDate.trim() : startDate;

  const isSanctioned =
    p.status === "APPROVED" ||
    p.status === "SIGNED_SOFTCOPY_SUBMITTED" ||
    p.status === "COMPLETED";
  const isPast = endDate < todayIso;

  const category: CalendarEvent["category"] = isSanctioned
    ? isPast
      ? "previous"
      : "approved"
    : "in_review";

  const statusLabel = isSanctioned
    ? isPast
      ? "Completed"
      : "Approved"
    : String(p.status || "IN REVIEW").replace(/_/g, " ");

  const firstTiming =
    Array.isArray(p.subEvents) && p.subEvents[0]?.timings
      ? p.subEvents[0].timings
      : p.dateDisplay || p.eventMode || "Schedule TBD";

  return {
    id: String(p._id),
    name: p.eventName || "Untitled Event",
    society: p.society || "KSAC Society",
    date: startDate,
    endDate,
    dateDisplay: p.dateDisplay,
    time: firstTiming,
    venue: p.venueCampus || "Campus Venue",
    category,
    statusLabel,
    budget: p.budgetTotal ? `₹${Number(p.budgetTotal).toLocaleString("en-IN")}` : undefined,
    mode: (p.eventMode as CalendarEvent["mode"]) || "OFFLINE",
    summary: p.summary || p.background || "",
    subEvents: Array.isArray(p.subEvents) ? p.subEvents : [],
  };
}

export default function LandingPage() {
  const router = useRouter();

  // User Session Check
  const [currentUser, setCurrentUser] = useState<IUser | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);

  // Events List & Calendar
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [eventsError, setEventsError] = useState<string | null>(null);
  const [calendarDate, setCalendarDate] = useState(() => new Date());
  const [selectedDayNumber, setSelectedDayNumber] = useState<number | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [activeTab, setActiveTab] = useState<"all" | "approved" | "previous">("approved");

  const [mobileView, setMobileView] = useState<"agenda" | "month">("agenda");

  const loadLiveProposals = useCallback(async () => {
    setLoadingEvents(true);
    setEventsError(null);
    try {
      const gwRes = await dispatchGateway<{ proposals: any[] }>(
        GATEWAY_OPCODES.FETCH_EVENT_PROPOSALS
      );
      if (!gwRes.ok) {
        setEventsError(gwRes.message || "Unable to load campus events at the moment.");
        setEvents([]);
        return;
      }
      const list = Array.isArray(gwRes.data?.proposals) ? gwRes.data.proposals : [];
      setEvents(list.map(mapProposalToCalendarEvent));
    } catch {
      setEventsError("Network error while loading campus events.");
      setEvents([]);
    } finally {
      setLoadingEvents(false);
    }
  }, []);

  // Session authentication (with silent refresh retry) and event loading
  useEffect(() => {
    async function initSession() {
      try {
        let res = await fetch("/api/auth/me");
        if (res.status === 401) {
          const refreshRes = await fetch("/api/auth/refresh", { method: "POST" }).catch(() => null);
          if (refreshRes && refreshRes.ok) {
            res = await fetch("/api/auth/me");
          }
        }
        if (!res.ok) {
          router.replace("/login?redirect=/landing");
          return;
        }
        const data = await res.json();
        if (data.user) {
          setCurrentUser(data.user);
          await loadLiveProposals();
        } else {
          router.replace("/login?redirect=/landing");
        }
      } catch {
        router.replace("/login?redirect=/landing");
      } finally {
        setLoadingUser(false);
      }
    }

    initSession();
  }, [router, loadLiveProposals]);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // ignore
    } finally {
      setCurrentUser(null);
      router.replace("/login");
    }
  };

  const currentYear = calendarDate.getFullYear();
  const currentMonth = calendarDate.getMonth();
  const today = new Date();
  const isCurrentMonth =
    today.getFullYear() === currentYear && today.getMonth() === currentMonth;

  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];

  const firstDayIndex = new Date(currentYear, currentMonth, 1).getDay();
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

  const handlePrevMonth = () => {
    setCalendarDate(new Date(currentYear, currentMonth - 1, 1));
    setSelectedDayNumber(null);
  };

  const handleNextMonth = () => {
    setCalendarDate(new Date(currentYear, currentMonth + 1, 1));
    setSelectedDayNumber(null);
  };

  const handleToday = () => {
    const now = new Date();
    setCalendarDate(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDayNumber(now.getDate());
  };

  const getEventsForDay = (day: number) => {
    const formattedDay = String(day).padStart(2, "0");
    const formattedMonth = String(currentMonth + 1).padStart(2, "0");
    const dateStr = `${currentYear}-${formattedMonth}-${formattedDay}`;
    return events.filter((e) => {
      const start = e.date;
      const end = e.endDate || e.date;
      return dateStr >= start && dateStr <= end;
    });
  };

  const filteredEventList = events.filter((e) => {
    if (activeTab === "all") return true;
    return e.category === activeTab;
  });

  const displayedEvents = selectedDayNumber
    ? getEventsForDay(selectedDayNumber)
    : [...filteredEventList].sort((a, b) => activeTab === "previous" ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date));

  if (loadingUser && !currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50">
        <div className="flex flex-col items-center gap-3">
          <div className="w-7 h-7 border-2 border-zinc-300 border-t-zinc-900 rounded-full animate-spin" />
          <span className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider">
            Loading KSAC Office Overview...
          </span>
        </div>
      </div>
    );
  }

  const canAccessOfficeHub = isAuthorizedForEventProposal(currentUser);
  const canDraftProposal = isSocietyLeadUser(currentUser) || isDeanOrSuperAdmin(currentUser);

  return (
    <div className="office-workflow flex min-h-screen flex-col">
      {currentUser && <Navbar user={currentUser} onLogout={handleLogout} />}
      <main className="office-shell flex-1 py-4 sm:py-7">
        <OfficeMasthead label="Student affairs" title="Campus events" className="rounded-t-xl">
          <p>Explore the KIIT student society calendar.</p>
        </OfficeMasthead>
        <section aria-label="Event schedule" className="rounded-b-xl border border-t-0 border-zinc-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-3 py-2 sm:px-6">
            <div className="flex flex-wrap gap-1" role="group" aria-label="Event filter">
              {([{ key: "approved", label: "Upcoming" }, { key: "previous", label: "Past" }, { key: "all", label: "All events" }] as const).map(({ key, label }) => (
                <button key={key} type="button" className="office-tab" aria-pressed={activeTab === key && selectedDayNumber === null} onClick={() => { setActiveTab(key); setSelectedDayNumber(null); setMobileView("agenda"); }}>{label}</button>
              ))}
            </div>
            <div className="flex gap-1 lg:hidden" role="group" aria-label="Calendar view">
              <button type="button" className="office-tab" aria-pressed={mobileView === "agenda"} onClick={() => setMobileView("agenda")}>Agenda</button>
              <button type="button" className="office-tab" aria-pressed={mobileView === "month"} onClick={() => setMobileView("month")}>Month</button>
            </div>
          </div>

          {eventsError && (
            <div role="alert" className="m-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              <p>{eventsError}</p>
              <button type="button" onClick={loadLiveProposals} className="office-button">Retry</button>
            </div>
          )}

          <div className="grid min-w-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <section className={(mobileView === "month" ? "block " : "hidden ") + "min-w-0 bg-[#f7f8f4] p-3 sm:p-6 lg:block lg:border-r lg:border-zinc-200"} aria-label="Month calendar">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold tracking-tight">
                  {monthNames[currentMonth]} <span className="font-mono tabular-nums">{currentYear}</span>
                </h2>
                <div className="flex flex-wrap gap-1">
                  <button type="button" onClick={handlePrevMonth} className="office-button" aria-label="Previous month">←</button>
                  <button type="button" onClick={handleToday} className="office-button">Today</button>
                  <button type="button" onClick={handleNextMonth} className="office-button" aria-label="Next month">→</button>
                </div>
              </div>
              <div className="grid grid-cols-7 gap-1 text-center sm:gap-1.5">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <span key={day} className="pb-1 text-[11px] text-zinc-600">{day}</span>)}
                {Array.from({ length: firstDayIndex }, (_, index) => <span key={"blank-" + index} aria-hidden="true" />)}
                {Array.from({ length: daysInMonth }, (_, index) => {
                  const day = index + 1;
                  const dayEvents = getEventsForDay(day);
                  const approved = dayEvents.some((event) => event.category === "approved");
                  const selected = day === selectedDayNumber;
                  const isToday = isCurrentMonth && today.getDate() === day;
                  return (
                    <button
                      type="button"
                      key={day}
                      aria-label={monthNames[currentMonth] + " " + day + (dayEvents.length ? ", " + dayEvents.length + (dayEvents.length === 1 ? " event" : " events") : "")}
                      aria-current={isToday ? "date" : undefined}
                      aria-pressed={selected}
                      onClick={() => { setSelectedDayNumber(day); setMobileView("agenda"); }}
                      className={"relative min-h-10 min-w-0 cursor-pointer rounded-md border font-mono text-xs tabular-nums sm:min-h-12 " +
                        (selected ? "border-[#95aa62] bg-[#dcec9d] font-semibold" : isToday ? "border-zinc-500 bg-white" : "border-zinc-200 bg-white hover:bg-zinc-100")}
                    >
                      {day}
                      {dayEvents.length > 0 && <span aria-hidden="true" className={"absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full " + (approved ? "bg-emerald-700" : "bg-zinc-500")} />}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className={(mobileView === "agenda" ? "block " : "hidden ") + "min-w-0 p-3 sm:p-6 lg:block"} aria-label="Event agenda">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-zinc-200 pb-3">
                <h2 className={"text-lg font-semibold tracking-tight " + (selectedDayNumber ? "font-mono tabular-nums" : "")}>
                  {selectedDayNumber ? monthNames[currentMonth] + " " + selectedDayNumber : activeTab === "approved" ? "Upcoming events" : activeTab === "previous" ? "Past events" : "All events"}
                </h2>
                {selectedDayNumber && <button type="button" className="office-button" onClick={() => setSelectedDayNumber(null)}>Clear date</button>}
              </div>
              {loadingEvents ? (
                <p className="py-8 text-sm text-zinc-600" role="status">Loading events…</p>
              ) : displayedEvents.length === 0 ? (
                <div className="py-8">
                  <p className="font-medium">{selectedDayNumber ? "No events on this date." : "No events in this view."}</p>
                  <p className="mt-1 text-sm text-zinc-600">{selectedDayNumber ? "Choose another date or clear the date filter." : canDraftProposal ? "Open the Office Hub to create a proposal." : "Campus events appear here once approved."}</p>
                </div>
              ) : (
                <ul className="divide-y divide-zinc-200">
                  {displayedEvents.map((event) => (
                    <li key={event.id}>
                      <button type="button" onClick={() => setSelectedEvent(event)} className="w-full cursor-pointer rounded-sm py-4 text-left hover:bg-zinc-50">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-mono text-xs tabular-nums text-zinc-600">{event.date} · {event.time}</p>
                          <span className={event.category === "approved" ? "approved-badge" : "subtle-badge"}>{event.statusLabel}</span>
                        </div>
                        <h3 className="mt-2 text-xl font-semibold tracking-tight">{event.name}</h3>
                        <p className="mt-1 text-sm text-zinc-600">{event.society} · {event.venue}</p>
                        {canAccessOfficeHub && event.budget && <p className="mt-1 font-mono text-xs tabular-nums text-zinc-700">{event.budget}</p>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </section>
      </main>
      <footer className="office-shell py-5 text-sm text-zinc-600">KIIT Student Activity Centre</footer>

      {/* Public Event Details Modal (Accessible to Normal Students & All Users) */}
      {selectedEvent && (
        <OfficeDialog labelledBy="event-modal-title" onDismiss={() => setSelectedEvent(null)}>
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-zinc-100">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-zinc-100 text-zinc-700 border border-zinc-200/80">
                    {selectedEvent.society}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-medium border ${
                      selectedEvent.category === "approved"
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200/80"
                        : "bg-zinc-100 text-zinc-600 border-zinc-200/80"
                    }`}
                  >
                    {selectedEvent.statusLabel}
                  </span>
                </div>
                <h3 id="event-modal-title" className="text-xl font-semibold text-zinc-900 tracking-tight">
                  {selectedEvent.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="px-2.5 py-1.5 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-600 hover:bg-zinc-100 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200/80">
                <span className="block text-[10px] font-medium text-zinc-500 uppercase tracking-wider">
                  Schedule
                </span>
                <span className="font-mono tabular-nums font-medium text-zinc-900 mt-1 block">
                  {selectedEvent.dateDisplay || `${selectedEvent.date}${selectedEvent.endDate && selectedEvent.endDate !== selectedEvent.date ? ` to ${selectedEvent.endDate}` : ""}`}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200/80">
                <span className="block text-[10px] font-medium text-zinc-500 uppercase tracking-wider">
                  Venue
                </span>
                <span className="font-medium text-zinc-900 mt-1 block">{selectedEvent.venue}</span>
              </div>
              <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200/80">
                <span className="block text-[10px] font-medium text-zinc-500 uppercase tracking-wider">
                  Mode
                </span>
                <span className="font-medium text-zinc-900 mt-1 block">{selectedEvent.mode}</span>
              </div>
            </div>

            {selectedEvent.summary && (
              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider">
                  Event Overview
                </span>
                <p className="text-xs sm:text-sm text-zinc-700 leading-relaxed bg-zinc-50 border border-zinc-200/80 rounded-xl p-3.5">
                  {selectedEvent.summary}
                </p>
              </div>
            )}

            {Array.isArray(selectedEvent.subEvents) && selectedEvent.subEvents.length > 0 && (
              <div className="space-y-2">
                <span className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider">
                  Session Schedule
                </span>
                <div className="space-y-2">
                  {selectedEvent.subEvents.map((se, idx) => (
                    <div key={idx} className="p-3 rounded-xl border border-zinc-200/80 bg-white text-xs space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-zinc-900">{se.name}</span>
                        <span className="font-mono tabular-nums text-[11px] text-zinc-500">
                          {se.dayLabel || `Day ${idx + 1}`} {se.date ? `(${se.date})` : ""} {se.timings ? `• ${se.timings}` : ""}
                        </span>
                      </div>
                      {se.description && <p className="text-zinc-600">{se.description}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}
        </OfficeDialog>
      )}
    </div>
  );
}
