import { Suspense, lazy, useState } from "react";
import "./CtaButton.scss";
import CalendarIcon from "../../icons/CalendarIcon";
import CalendarDaysIcon from "../../icons/CalendarDaysIcon";
import { motion } from "framer-motion";
import { CTAButtonAppear } from "../../animations/motionPresets";
import { track } from "../../analytics/tracker";

// the calendar and Firebase are only downloaded once someone is about to book
const loadModal = () => import("../custom_calendar/CalendarModal");
const CalendarModal = lazy(loadModal);

const CtaButton = () => {
  const [modalActive, setModalActive] = useState(false);
  const toggleModal = () => setModalActive((prev) => !prev);
  const openModal = () => {
    track("booking_open");
    toggleModal();
  };

  return (
    <>
      <motion.div
        initial="hidden"
        animate="show"
        variants={CTAButtonAppear({ delay: 0.5 })}
        className="cta-button-link"
        onClick={openModal}
        onPointerEnter={() => void loadModal()}
        onFocus={() => void loadModal()}
      >
        <button className="button">
          <CalendarDaysIcon />
          <span className="text">Zaplanuj Lekcje</span>
          <div className="icon">
            <CalendarIcon />
          </div>
        </button>
      </motion.div>

      {modalActive && (
        <Suspense fallback={null}>
          <CalendarModal onClose={toggleModal} />
        </Suspense>
      )}
    </>
  );
};

export default CtaButton;
