import React, { useEffect, useMemo, useState } from "react";
import { DayPicker, type Matcher } from "react-day-picker";
import { pl } from "date-fns/locale";

import CalendarForm, { type ContactDraft } from "./form/CalendarForm";
import DailyAvailabilityBar from "./DailyAvailabilityBar";
import { track } from "../../analytics/tracker";
import { fetchAvailability, type DayAvailability } from "../../booking/availability";
import {
  DAYS_AHEAD,
  MAX_SLOTS,
  WORKING_HOURS,
  dayCells,
  lessonAt,
  makeSlot,
  slotInterval,
  sortSlots,
  toDateISO,
  type MeetingSlot,
} from "../../booking/schedule";

import "react-day-picker/style.css";
import "./CustomCalendar.scss";

interface ICustomCalendar {
  onClose: () => void;
  /** Tells the modal whether closing now would lose something. */
  onDirtyChange?: (dirty: boolean) => void;
}

const DURATIONS = [
  { minutes: 60, label: "1H" },
  { minutes: 90, label: "1.5H" },
  { minutes: 120, label: "2H" },
];

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

const SlotsTable: React.FC<{ slots: MeetingSlot[]; onRemove?: (id: string) => void }> = ({ slots, onRemove }) => (
  <table className="slots-table">
    <thead>
      <tr>
        <th>Dzień</th>
        <th>Data</th>
        <th>Czas</th>
        {onRemove && <th aria-label="Akcje"></th>}
      </tr>
    </thead>
    <tbody>
      {slots.map((s) => {
        const { start, end } = slotInterval(s);
        return (
          <tr key={s.id} className="data-row">
            <td>{s.weekday}</td>
            <td>{s.dateISO.slice(8)}.{s.dateISO.slice(5, 7)}</td>
            <td>
              {start}–{end}
            </td>
            {onRemove && (
              <td>
                <button type="button" onClick={() => onRemove(s.id)} className="remove-slot" aria-label={`Usuń ${s.weekday} ${start}`}>
                  Usuń
                </button>
              </td>
            )}
          </tr>
        );
      })}
    </tbody>
  </table>
);

const CustomCalendar: React.FC<ICustomCalendar> = ({ onClose, onDirtyChange }) => {
  const [step, setStep] = useState<1 | 2 | 3>(1); // 1 - calendar, 2 - form, 3 - sent
  const [selectedSlots, setSelectedSlots] = useState<MeetingSlot[]>([]);
  const [contact, setContact] = useState<ContactDraft | undefined>(); // kept when going back to the calendar

  const [day, setDay] = useState<Date | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [duration, setDuration] = useState(60);
  const [availability, setAvailability] = useState<(DayAvailability & { dateISO: string }) | null>(null);

  const tomorrow = addDays(new Date(), 1);
  const maxDay = addDays(tomorrow, DAYS_AHEAD);
  const dateISO = day ? toDateISO(day) : null;
  const full = selectedSlots.length >= MAX_SLOTS;

  useEffect(() => {
    if (!dateISO) return;
    let current = true; // ignore a slow answer for a day the client has already left
    fetchAvailability(dateISO).then((a) => current && setAvailability({ ...a, dateISO }));
    return () => {
      current = false;
    };
  }, [dateISO]);

  useEffect(() => {
    onDirtyChange?.(selectedSlots.length > 0 && step !== 3);
  }, [onDirtyChange, selectedSlots.length, step]);

  const loaded = availability?.dateISO === dateISO ? availability : null;
  const cells = useMemo(() => {
    if (!day) return [];
    const own = selectedSlots.filter((s) => s.dateISO === toDateISO(day)).map(slotInterval);
    return dayCells(WORKING_HOURS[day.getDay()], duration, [...(loaded?.busy ?? []), ...own]);
  }, [day, duration, loaded, selectedSlots]);

  // a start time only counts while it still fits (length changed, busy times arrived)
  const picked = start && loaded && cells.some((c) => c.start === start && c.canStart) ? lessonAt(start, duration) : null;

  const disabledDays: Matcher[] = [
    { before: tomorrow },
    { after: maxDay },
    { dayOfWeek: Object.keys(WORKING_HOURS).map(Number).filter((d) => !WORKING_HOURS[d]) },
  ];

  const pickDay = (d: Date) => {
    if (dateISO === toDateISO(d)) return;
    setDay(d);
    setStart(null);
  };

  const addSlot = () => {
    if (!day || !picked || full) return;
    setSelectedSlots((prev) => sortSlots([...prev, makeSlot(day, picked.start, duration)]));
    track("slot_pick");
    setDay(null);
    setStart(null);
  };

  return (
    <div className="custom-calendar">
      <button type="button" className="close-x" onClick={onClose} aria-label="Zamknij">
        ✕
      </button>
      <h1 className="modal-title" id="booking-title">
        Zaplanuj Spotkanie
      </h1>

      {step === 1 && (
        <div className="time-options" role="group" aria-label="Długość lekcji">
          {DURATIONS.map((d) => (
            <button
              key={d.minutes}
              type="button"
              aria-pressed={duration === d.minutes}
              className={`time-option ${duration === d.minutes ? "active" : ""}`}
              onClick={() => setDuration(d.minutes)}
            >
              {d.label}
            </button>
          ))}
        </div>
      )}

      {step === 1 && (
        <div className="calendar-step">
          <DayPicker
            mode="single"
            locale={pl}
            weekStartsOn={1}
            defaultMonth={tomorrow}
            startMonth={tomorrow}
            endMonth={maxDay}
            selected={day ?? undefined}
            onSelect={() => {}} // makes `selected` the only source of truth; clicks go through onDayClick
            disabled={disabledDays}
            onDayClick={(d, modifiers) => !modifiers.disabled && pickDay(d)}
            modifiers={{ booked: selectedSlots.map((s) => new Date(`${s.dateISO}T00:00:00`)) }}
            modifiersClassNames={{ selected: "my-selected", today: "my-today", booked: "my-booked" }}
          />

          {day && (
            <>
              <DailyAvailabilityBar cells={cells} selected={picked} onPick={setStart} loading={!loaded} />
              <p className="slot-hint" role="status">
                {!loaded
                  ? "Sprawdzam wolne terminy…"
                  : !cells.some((c) => c.canStart)
                    ? "Brak wolnych terminów tej długości. Wybierz inny dzień lub krótszą lekcję."
                    : !loaded.verified
                      ? "Nie udało się sprawdzić kalendarza. Wybierz termin, a Wojtek go potwierdzi."
                      : null}
              </p>
              {full ? (
                <p className="slot-hint">Możesz wybrać maksymalnie {MAX_SLOTS} terminów naraz.</p>
              ) : (
                <button type="button" className="approve-date-btn" disabled={!picked} onClick={addSlot}>
                  {picked ? `Dodaj ${picked.start}–${picked.end}` : "Wybierz godzinę"}
                </button>
              )}
            </>
          )}

          <div className="sidebar">
            <h3>
              Wybrane terminy{selectedSlots.length > 0 && ` ${selectedSlots.length}/${MAX_SLOTS}`}
            </h3>
            {selectedSlots.length === 0 ? (
              <p>Brak wybranych terminów</p>
            ) : (
              <SlotsTable slots={selectedSlots} onRemove={(id) => setSelectedSlots((prev) => prev.filter((p) => p.id !== id))} />
            )}
          </div>

          <button
            type="button"
            disabled={selectedSlots.length === 0}
            className="next-step-btn"
            onClick={() => {
              track("booking_form");
              setStep(2);
            }}
          >
            Dane Kontaktowe →
          </button>
        </div>
      )}

      {step === 2 && (
        <CalendarForm
          selectedSlots={selectedSlots}
          initial={contact}
          onBack={(draft) => {
            setContact(draft);
            setStep(1);
          }}
          onSent={() => setStep(3)}
        />
      )}

      {step === 3 && (
        <div className="booking-sent calendar-step" role="status">
          <h2>Zgłoszenie wysłane ✅</h2>
          <p>Wojtek sprawdzi wybrane terminy i odezwie się, żeby je potwierdzić.</p>
          <div className="sidebar">
            <SlotsTable slots={selectedSlots} />
          </div>
          <button type="button" className="next-step-btn" onClick={onClose}>
            Zamknij
          </button>
        </div>
      )}

      {/* Hidden gradient defs used by CSS */}
      <svg width="0" height="0" aria-hidden>
        <defs>
          <linearGradient id="chevronGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop stopColor="#39ff14" offset="0%" />
            <stop stopColor="#004300" offset="100%" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
};

export default CustomCalendar;
