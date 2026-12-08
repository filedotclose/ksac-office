"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { IUser } from "@/types/user";
import Navbar from "@/components/Navbar";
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

  // Digital Clock State (Asia/Kolkata IST)
  const [clockTime, setClockTime] = useState<string>("");
  const [clockDate, setClockDate] = useState<string>("");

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
  const [activeTab, setActiveTab] = useState<"all" | "approved" | "previous">("all");

  // IST Clock interval
  useEffect(() => {
    function updateClock() {
      const now = new Date();
      setClockTime(
        now.toLocaleTimeString("en-IN", {
          timeZone: "Asia/Kolkata",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        })
      );
      setClockDate(
        now.toLocaleDateString("en-IN", {
          timeZone: "Asia/Kolkata",
          weekday: "short",
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      );
    }
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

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
    : filteredEventList;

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
    <div className="relative min-h-screen flex flex-col bg-zinc-50 text-zinc-900">
      {currentUser && <Navbar user={currentUser} onLogout={handleLogout} />}

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 sm:pt-28 md:pt-32 pb-12 sm:pb-16 w-full space-y-12">
        {/* Hero Overview */}
        <section className="max-w-4xl space-y-5 animate-entrance">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md border border-zinc-200/80 bg-white text-zinc-700 text-[11px] font-medium uppercase tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
              <span>Office of the Dean, Student Affairs</span>
              <span className="text-zinc-300">&bull;</span>
              <span className="font-mono text-zinc-900">KSAC Portal</span>
            </div>

            <div className="inline-flex items-center gap-2 bg-white border border-zinc-200/80 px-3 py-1 rounded-md shadow-xs">
              <span className="text-xs font-mono tabular-nums font-medium text-zinc-900">
                {clockTime || "--:--:--"}
              </span>
              <span className="text-[10px] font-medium text-zinc-500 uppercase tracking-wider">
                IST
              </span>
              <span className="text-zinc-300">&bull;</span>
              <span className="text-[11px] font-mono tabular-nums text-zinc-600">
                {clockDate}
              </span>
            </div>
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-semibold text-zinc-900 tracking-tight leading-[1.1]">
            Institutional Event Planning, Notesheets &amp; Sanctions.
          </h1>

          <p className="text-base sm:text-lg text-zinc-600 leading-relaxed max-w-2xl">
            The unified workspace for KIIT student societies. Draft statutory A4 event proposals, coordinate 3-tier approvals from Student Lead to Faculty In-Charge and Dean KSAC, and track sanctioned campus activities.
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            {canDraftProposal && (
              <button
                type="button"
                onClick={() => router.push("/dashboard")}
                className="px-5 py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white font-medium text-xs sm:text-sm transition-colors shadow-xs active:scale-[0.99] cursor-pointer touch-btn"
              >
                + Draft Event Proposal
              </button>
            )}
            {canAccessOfficeHub ? (
              <button
                type="button"
                onClick={() => router.push("/dashboard")}
                className={
                  canDraftProposal
                    ? "px-5 py-3 rounded-xl border border-zinc-200/80 bg-white hover:bg-zinc-100 text-zinc-800 font-medium text-xs sm:text-sm transition-colors shadow-xs cursor-pointer touch-btn"
                    : "px-5 py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white font-medium text-xs sm:text-sm transition-colors shadow-xs active:scale-[0.99] cursor-pointer touch-btn"
                }
              >
                Open Office Hub &rarr;
              </button>
            ) : (
              <a
                href="#event-calendar"
                className="px-5 py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white font-medium text-xs sm:text-sm transition-colors shadow-xs active:scale-[0.99] inline-flex items-center touch-btn"
              >
                Browse Upcoming Campus Events
              </a>
            )}
          </div>

          <div className="pt-4 grid grid-cols-3 max-w-lg border-t border-zinc-200/80 text-xs">
            <div className="space-y-0.5">
              <div className="text-lg sm:text-xl font-semibold text-zinc-900 font-mono tabular-nums">
                31+
              </div>
              <div className="text-zinc-500 font-medium uppercase text-[11px] tracking-wider">
                Active Societies
              </div>
            </div>
            <div className="space-y-0.5 border-l border-zinc-200 pl-4">
              <div className="text-lg sm:text-xl font-semibold text-zinc-900 font-mono tabular-nums">
                3-Tier
              </div>
              <div className="text-zinc-500 font-medium uppercase text-[11px] tracking-wider">
                Approval Pipeline
              </div>
            </div>
            <div className="space-y-0.5 border-l border-zinc-200 pl-4">
              <div className="text-lg sm:text-xl font-semibold text-zinc-900 font-mono tabular-nums">
                100%
              </div>
              <div className="text-zinc-500 font-medium uppercase text-[11px] tracking-wider">
                Digital Sanctions
              </div>
            </div>
          </div>
        </section>

        {/* Event Schedule & Calendar Section */}
        <section id="event-calendar" className="space-y-6 pt-6 border-t border-zinc-200/80">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900">
                Event Schedule &amp; Calendar
              </h2>
              <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
                Live Dean-sanctioned society events and campus schedule synchronized from KSAC records.
              </p>
            </div>

            <div className="inline-flex items-center p-1 rounded-xl bg-white border border-zinc-200/80 text-xs shadow-xs">
              <button
                type="button"
                onClick={() => setActiveTab("all")}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                  activeTab === "all"
                    ? "bg-zinc-900 text-white"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                All Events
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("approved")}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                  activeTab === "approved"
                    ? "bg-zinc-900 text-white"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                Approved Upcoming
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("previous")}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                  activeTab === "previous"
                    ? "bg-zinc-900 text-white"
                    : "text-zinc-600 hover:text-zinc-900"
                }`}
              >
                Past Events
              </button>
            </div>
          </div>

          {eventsError && (
            <div
              role="alert"
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-red-50 border border-red-200 rounded-2xl p-4 text-xs text-red-800"
            >
              <span className="font-medium">{eventsError}</span>
              <button
                type="button"
                onClick={loadLiveProposals}
                className="px-3 py-1.5 rounded-lg bg-zinc-900 text-white font-medium hover:bg-zinc-800 transition-colors cursor-pointer self-start sm:self-auto"
              >
                Retry Sync
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Interactive Calendar Card */}
            <div className="lg:col-span-7 bg-white border border-zinc-200/80 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
              <div className="flex items-center justify-between pb-3 border-b border-zinc-100">
                <h3 className="font-semibold text-sm sm:text-base text-zinc-900 font-mono tabular-nums">
                  {monthNames[currentMonth]} {currentYear}
                </h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    className="px-2.5 py-1 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-medium transition-colors cursor-pointer"
                  >
                    &larr; Prev
                  </button>
                  <button
                    type="button"
                    onClick={handleToday}
                    className="px-2.5 py-1 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-zinc-800 text-xs font-medium transition-colors cursor-pointer"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={handleNextMonth}
                    className="px-2.5 py-1 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-medium transition-colors cursor-pointer"
                  >
                    Next &rarr;
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center py-1 text-[11px] font-medium text-zinc-400 uppercase tracking-wider">
                <div>Sun</div>
                <div>Mon</div>
                <div>Tue</div>
                <div>Wed</div>
                <div>Thu</div>
                <div>Fri</div>
                <div>Sat</div>
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: firstDayIndex }).map((_, i) => (
                  <div key={`empty-${i}`} className="h-14 sm:h-16 rounded-xl bg-zinc-50/60" />
                ))}

                {Array.from({ length: daysInMonth }).map((_, i) => {
                  const day = i + 1;
                  const dayEvents = getEventsForDay(day);
                  const hasApproved = dayEvents.some((e) => e.category === "approved");
                  const hasOther = dayEvents.some((e) => e.category !== "approved");
                  const isSelected = selectedDayNumber === day;
                  const isToday = isCurrentMonth && today.getDate() === day;

                  return (
                    <button
                      type="button"
                      key={`day-${day}`}
                      onClick={() => setSelectedDayNumber(day)}
                      className={`h-14 sm:h-16 rounded-xl p-2 flex flex-col justify-between border transition-colors cursor-pointer text-left ${
                        isSelected
                          ? "bg-zinc-900 border-zinc-900 text-white"
                          : isToday
                          ? "bg-white border-zinc-900/50 text-zinc-900"
                          : dayEvents.length > 0
                          ? "bg-white hover:border-zinc-400 border-zinc-200"
                          : "bg-zinc-50/70 border-zinc-100 text-zinc-400 hover:bg-zinc-100/70"
                      }`}
                    >
                      <span
                        className={`text-xs font-medium font-mono tabular-nums ${
                          isSelected
                            ? "text-white"
                            : isToday || dayEvents.length > 0
                            ? "text-zinc-900"
                            : "text-zinc-400"
                        }`}
                      >
                        {day}
                      </span>

                      <div className="flex items-center gap-1">
                        {hasApproved && (
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isSelected ? "bg-emerald-400" : "bg-emerald-600"
                            }`}
                            title="Approved Event"
                          />
                        )}
                        {hasOther && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isSelected ? "bg-zinc-400" : "bg-zinc-400"
                            }`}
                            title="Scheduled / Past Event"
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-zinc-100 flex flex-wrap items-center gap-4 text-xs text-zinc-500 font-medium">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-600" />
                  Dean Approved
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                  Other / Past Event
                </span>
                {selectedDayNumber && (
                  <button
                    type="button"
                    onClick={() => setSelectedDayNumber(null)}
                    className="ml-auto text-xs text-zinc-900 font-medium hover:underline cursor-pointer"
                  >
                    Reset Date Filter
                  </button>
                )}
              </div>
            </div>

            {/* Event List Feed */}
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center justify-between pb-1">
                <h3 className="font-semibold text-sm text-zinc-900">
                  {selectedDayNumber
                    ? `Events on ${monthNames[currentMonth]} ${selectedDayNumber}, ${currentYear}`
                    : activeTab === "approved"
                    ? "Approved Upcoming Events"
                    : activeTab === "previous"
                    ? "Past Completed Events"
                    : "Live Society Events"}
                </h3>
                <span className="text-xs text-zinc-500 font-mono tabular-nums font-medium">
                  {loadingEvents ? "..." : `${displayedEvents.length} listed`}
                </span>
              </div>

              {loadingEvents ? (
                <div className="space-y-2.5" aria-busy="true" aria-label="Loading events">
                  {[1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="bg-white border border-zinc-200/80 rounded-2xl p-4 space-y-2.5 animate-pulse"
                    >
                      <div className="h-3 w-1/3 bg-zinc-200 rounded" />
                      <div className="h-4 w-3/4 bg-zinc-200 rounded" />
                      <div className="h-3 w-1/2 bg-zinc-100 rounded" />
                    </div>
                  ))}
                </div>
              ) : displayedEvents.length === 0 ? (
                <div className="bg-white border border-zinc-200/80 rounded-2xl p-8 text-center space-y-2 shadow-xs">
                  <p className="text-sm font-medium text-zinc-800">
                    No events found for this selection.
                  </p>
                  <p className="text-xs text-zinc-500">
                    {selectedDayNumber
                      ? "Try selecting another calendar date or resetting the date filter."
                      : canDraftProposal
                      ? "No sanctioned or active proposals match this filter yet. Initiate one from the Office Hub."
                      : "Approved campus events will appear here once sanctioned by Dean KSAC."}
                  </p>
                  {selectedDayNumber && (
                    <button
                      type="button"
                      onClick={() => setSelectedDayNumber(null)}
                      className="mt-2 px-3 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-medium text-zinc-800 cursor-pointer"
                    >
                      Show All Events
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {displayedEvents.map((event) => (
                    <button
                      type="button"
                      key={event.id}
                      onClick={() => setSelectedEvent(event)}
                      className="w-full text-left bg-white border border-zinc-200/80 rounded-2xl p-4 hover:border-zinc-400 transition-colors space-y-2 shadow-xs cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono tabular-nums text-zinc-500 font-medium">
                          {event.date} &bull; {event.time}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-medium uppercase tracking-wider border ${
                            event.category === "approved"
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200/80"
                              : "bg-zinc-100 text-zinc-600 border-zinc-200/80"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              event.category === "approved" ? "bg-emerald-600" : "bg-zinc-400"
                            }`}
                          />
                          {event.statusLabel}
                        </span>
                      </div>

                      <h4 className="font-semibold text-sm text-zinc-900 leading-snug">
                        {event.name}
                      </h4>

                      <div className="text-xs text-zinc-500 space-y-1">
                        <div>
                          <span className="text-zinc-400">Organized by:</span>{" "}
                          <span className="text-zinc-800 font-medium">{event.society}</span>
                        </div>
                        <div className="flex items-center justify-between pt-1.5 border-t border-zinc-100">
                          <span>
                            {event.venue} &bull;{" "}
                            <span className="uppercase text-[10px] font-medium text-zinc-700">
                              {event.mode}
                            </span>
                          </span>
                          {canAccessOfficeHub && event.budget ? (
                            <span className="font-mono tabular-nums font-medium text-zinc-900">
                              {event.budget}
                            </span>
                          ) : (
                            <span className="text-[11px] font-medium text-zinc-600">
                              View details &rarr;
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Institutional Capabilities Grid */}
        <section className="space-y-4 pt-6 border-t border-zinc-200/80">
          <div>
            <h3 className="text-lg font-semibold tracking-tight text-zinc-900">
              Institutional Capabilities
            </h3>
            <p className="text-xs sm:text-sm text-zinc-500">
              Built for institutional integrity, audit transparency, and structured university approvals.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-zinc-200/80 rounded-2xl p-5 space-y-2 shadow-xs">
              <span className="text-xs font-mono tabular-nums font-medium text-zinc-400">01</span>
              <h4 className="font-semibold text-zinc-900 text-sm">Pre-Approvals</h4>
              <p className="text-xs text-zinc-600 leading-relaxed">
                Submit rough event concepts for early FIC &amp; Dean clearance before full notesheet drafting.
              </p>
            </div>

            <div className="bg-white border border-zinc-200/80 rounded-2xl p-5 space-y-2 shadow-xs">
              <span className="text-xs font-mono tabular-nums font-medium text-zinc-400">02</span>
              <h4 className="font-semibold text-zinc-900 text-sm">3-Tier Hierarchy</h4>
              <p className="text-xs text-zinc-600 leading-relaxed">
                Society President / VP drafting &rarr; FIC &amp; KSAC Faculty review &rarr; Dean KSAC sanction.
              </p>
            </div>

            <div className="bg-white border border-zinc-200/80 rounded-2xl p-5 space-y-2 shadow-xs">
              <span className="text-xs font-mono tabular-nums font-medium text-zinc-400">03</span>
              <h4 className="font-semibold text-zinc-900 text-sm">Security &amp; Protocol</h4>
              <p className="text-xs text-zinc-600 leading-relaxed">
                Campus security guards, shawls, brass diya lamps, and VIP kit requisitions with department dispatch.
              </p>
            </div>

            <div className="bg-white border border-zinc-200/80 rounded-2xl p-5 space-y-2 shadow-xs">
              <span className="text-xs font-mono tabular-nums font-medium text-zinc-400">04</span>
              <h4 className="font-semibold text-zinc-900 text-sm">A4 Formal Proposals</h4>
              <p className="text-xs text-zinc-600 leading-relaxed">
                Export statutory notesheets with letterhead seals, itemized budgets, and verified signatory blocks.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-200/80 bg-white py-8 text-center text-xs text-zinc-500">
        <div className="max-w-7xl mx-auto px-4 space-y-1">
          <p className="font-medium text-zinc-700">
            KIIT Student Activity Centre (KSAC) &bull; Kalinga Institute of Industrial Technology (KIIT)
          </p>
          <p className="text-[11px] text-zinc-400">
            Deemed to be University, Bhubaneswar, Odisha, India &bull; Official Institutional Operations
          </p>
        </div>
      </footer>

      {/* Public Event Details Modal (Accessible to Normal Students & All Users) */}
      {selectedEvent && (
        <div
          className="fixed inset-0 z-50 bg-zinc-950/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="event-modal-title"
        >
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-5 border border-zinc-200/80 shadow-lg max-h-[88vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-zinc-100">
              <div className="space-y-1.5">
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
          </div>
        </div>
      )}
    </div>
  );
}
