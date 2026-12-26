import React, { useState, useEffect } from "react";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, Controller } from "react-hook-form";

import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "../../../utils/firebase";
import { track } from "../../../analytics/tracker";

import "./CalendarForm.scss";

const schoolOptions = ["Szkola Podstawowa", "Liceum", "Technikum", "Studia I"] as const;

const ContactSchema = z.object({
  fullName: z.string().min(2, "Wprowadź pełne imię i nazwisko"),
  email: z.string().email("Nieprawidłowy adres email"),
  phone: z
    .string()
    .refine((val) => !val || /^[0-9+\s()-]+$/.test(val), "Nieprawidłowy numer telefonu"),
  school: z.enum(schoolOptions, { error: "Wybierz szkołę" }),
  classSemester: z.string().min(1, "Wybierz klasę lub semestr"),
  where: z.enum(["online", "onsite"], { error: "Wybierz: online czy na miejscu" }),
  additionalInfo: z.string().max(1000, "Maksymalnie 1000 znaków").optional(),
});

type ContactFormData = z.infer<typeof ContactSchema>;

interface ICalendarForm {
  selectedSlots: MeetingSlot[];
  setStep: (step: 1 | 2) => void;
  onSent: () => void;
}

type MeetingSlot = {
  id: string; // unique id
  dateISO: string; // yyyy-mm-dd (local)
  weekday: string; // localized weekday (pl-PL)
  startHour: number; // 9..17
  startMinute: number; // 0|30
  durationMinutes: number; // 60|90|120...
};

const CalendarForm: React.FC<ICalendarForm> = ({ selectedSlots, setStep, onSent }) => {
  const [alertMessage, setAlertMessage] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ContactFormData>({
    resolver: zodResolver(ContactSchema),
    // without a default the untouched phone field is undefined and blocks the form
    defaultValues: { phone: "+48 " },
  });

  useEffect(() => {
    if (!alertMessage) return;
    const id = setTimeout(() => setAlertMessage(null), 6000);
    return () => clearTimeout(id);
  }, [alertMessage]);

  const submitData = async (data: ContactFormData) => {
    console.log("Wybrane sloty:", selectedSlots);
    console.log("Dane kontaktowe:", data);
    if (!selectedSlots.length) {
      setAlertMessage("Wybierz przynajmniej jeden termin przed wysłaniem.");
      return;
    }

    console.log("Wybrane sloty:", selectedSlots);
    console.log("Dane kontaktowe:", data);

    try {
      await addDoc(collection(db, "meetings"), {
        info: {
          fullName: data.fullName,
          email: data.email,
          // only the country code = no number given
          phone: data.phone.replace(/\D/g, "").length > 2 ? data.phone : "",
          school: data.school,
          classSemester: data.classSemester,
          additionalInfo: data.additionalInfo ?? null,
        },
        where: data.where, // "online" | "onsite"
        // one document, many slots
        slots: selectedSlots.map((slot) => ({
          id: slot.id,
          weekday: slot.weekday,
          startTime: `${slot.dateISO} / ${String(slot.startHour).padStart(2, "0")}:${String(
            slot.startMinute
          ).padStart(2, "0")}:00`,
          durationMinutes: slot.durationMinutes,
        })),
        createdAt: serverTimestamp(),
      });

      track("booking_sent");
      onSent();
    } catch (error) {
      console.error("❌ Error saving meeting request:", error);
      track("booking_error");
      setAlertMessage("Wystąpił błąd podczas wysyłania zgłoszenia. Spróbuj ponownie później.");
    }
  };

  return (
    <form className="calendar-form" onSubmit={handleSubmit(submitData)}>
      <h2 className="sub-heading">Wprowadź dane kontaktowe</h2>

      <input {...register("fullName")} placeholder="Imię i nazwisko" />
      {errors.fullName && <p className="error">{errors.fullName.message}</p>}

      <input {...register("email")} placeholder="Email" />
      {errors.email && <p className="error">{errors.email.message}</p>}

      <Controller
        name="phone"
        control={control}
        render={({ field }) => (
          <input
            {...field}
            className="form-input"
            onChange={(e) => {
              let value = e.target.value;

              // Always keep the leading "+"
              if (!value.startsWith("+")) {
                value = "+" + value.replace(/[^0-9\s]/g, "");
              }

              // Keep only digits and spaces after "+"
              value = "+" + value.slice(1).replace(/[^\d\s]/g, "");

              // Extract up to 2 digits for the country code after "+"
              const prefixMatch = value.match(/^\+(\d{0,2})/);
              const prefixDigits = prefixMatch ? prefixMatch[1] : "";
              const prefix = "+" + prefixDigits;

              // Get the rest (after prefix)
              let rest = value.slice(prefix.length).replace(/\s+/g, "").replace(/\D/g, "");

              // Format rest into groups of 3 digits (e.g. 123 456 789)
              rest = rest.replace(/(\d{3})(?=\d)/g, "$1 ");

              // Recombine prefix + rest (with a space if rest exists)
              let formatted = prefix + (rest ? " " + rest.trim() : "");

              // Prevent deleting "+" by ensuring field always starts with "+"
              if (!formatted.startsWith("+")) {
                formatted = "+" + formatted;
              }

              field.onChange(formatted);
            }}
            onKeyDown={(e) => {
              // Prevent deleting the "+"
              if (
                (e.key === "Backspace" || e.key === "Delete") &&
                e.currentTarget.selectionStart === 0
              ) {
                e.preventDefault();
              }
            }}
            value={field.value ?? "+48 "}
            maxLength={15}
            placeholder="+48 123 456 789"
          />
        )}
      />
      {errors.phone && <p className="error">{errors.phone.message}</p>}

      <select {...register("school")}>
        <option value="">Wybierz szkołę</option>
        {schoolOptions.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
      {errors.school && <p className="error">{errors.school.message}</p>}

      <input
        {...register("classSemester")}
        placeholder="Klasa / semestr"
        type="number"
        min="1"
        max="9"
      />
      {errors.classSemester && <p className="error">{errors.classSemester.message}</p>}

      <div className="where-options">
        <label className="where-option">
          <input type="radio" value="online" {...register("where")} />
          <span>Online</span>
        </label>
        <label className="where-option">
          <input type="radio" value="onsite" {...register("where")} />
          <span>Na miejscu</span>
        </label>
      </div>
      {errors.where && <p className="error">{errors.where.message}</p>}

      <textarea {...register("additionalInfo")} placeholder="Dodatkowe informacje..." rows={4} />

      {alertMessage && (
        <p className="error" role="alert">
          {alertMessage}
        </p>
      )}

      <div className="form-actions">
        <button type="button" onClick={() => setStep(1)}>
          ← Wróć
        </button>
        <button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Wysyłanie…" : "Wyślij"}
        </button>
      </div>
    </form>
  );
};

export default CalendarForm;
