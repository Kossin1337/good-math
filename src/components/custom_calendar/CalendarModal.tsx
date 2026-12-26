import React, { useCallback, useEffect, useRef } from "react";
import ReactDOM from "react-dom";
import CustomCalendar from "./CustomCalendar";
import { backdropVariants, modalVariants } from "../../animations/motionPresets";
import { motion, AnimatePresence } from "framer-motion";

import "./CalendarModal.scss";

interface CalendarModalProps {
  onClose: () => void;
}

const FOCUSABLE = "button:not(:disabled), a[href], input, select, textarea";

const CalendarModal: React.FC<CalendarModalProps> = ({ onClose }) => {
  const modalRoot = document.getElementById("modal-root");
  const dialog = useRef<HTMLDivElement>(null);
  const dirty = useRef(false);

  // a stray tap outside the window must not throw away the chosen times
  const requestClose = useCallback(() => {
    if (dirty.current && !window.confirm("Zamknąć? Wybrane terminy nie zostały jeszcze wysłane.")) return;
    onClose();
  }, [onClose]);
  const setDirty = useCallback((d: boolean) => {
    dirty.current = d;
  }, []);

  // keep the page still behind the modal; give focus back to the button that opened it
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    document.body.classList.add("no-scroll");
    dialog.current?.focus();
    return () => {
      document.body.classList.remove("no-scroll");
      opener?.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return requestClose();
      if (e.key !== "Tab" || !dialog.current) return;
      const items = [...dialog.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.tabIndex >= 0);
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === dialog.current)) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && (active === last || !dialog.current.contains(active))) {
        e.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [requestClose]);

  if (!modalRoot) return null;

  return ReactDOM.createPortal(
    <AnimatePresence>
      <motion.div
        initial="hidden"
        animate="show"
        exit="exit"
        variants={backdropVariants}
        className="calendar-modal-wrapper"
        onClick={requestClose}
      >
        <motion.div
          ref={dialog}
          role="dialog"
          aria-modal="true"
          aria-labelledby="booking-title"
          tabIndex={-1}
          initial="hidden"
          animate="show"
          exit="exit"
          variants={modalVariants}
          className="calendar-modal"
          onClick={(e) => e.stopPropagation()}
        >
          <CustomCalendar onClose={requestClose} onDirtyChange={setDirty} />
        </motion.div>
        <div className="blur-background"></div>
      </motion.div>
    </AnimatePresence>,
    modalRoot
  );
};

export default CalendarModal;
