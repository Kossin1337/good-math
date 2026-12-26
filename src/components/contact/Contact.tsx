import PhoneIcon from "../../icons/PhoneIcon";
import ContactForm from "./ContactForm";
import "./Contact.scss";
import { sectionHeader } from "../../animations/motionPresets";
import { motion } from "framer-motion";
import { track } from "../../analytics/tracker";

const Contact = () => {
  return (
    <section className="full-section contact-section" id="contact">
      <div className="header">
        <motion.h2
          initial="hidden"
          whileInView="show"
          variants={sectionHeader()}
          viewport={{ once: true, amount: 0.25 }}
          className="section-header"
        >
          Kontakt
        </motion.h2>
        <motion.a
          initial="hidden"
          whileInView="show"
          variants={sectionHeader()}
          viewport={{ once: true, amount: 0.25 }}
          className="phone-box"
          href="tel:+48601359229"
          onClick={() => track("phone_click")}
          aria-label="Zadzwoń"
        >
          <PhoneIcon />
          <h3 className="subsub-heading">+48 601 359 229</h3>
        </motion.a>
      </div>
      <motion.h2
        initial="hidden"
        whileInView="show"
        variants={sectionHeader(0.25)}
        viewport={{ once: true, amount: 0.25 }}
        className="form-header"
      >
        Formularz kontaktowy
      </motion.h2>
      <motion.span
        initial="hidden"
        whileInView="show"
        variants={sectionHeader(2)}
        viewport={{ once: true, amount: 0.25 }}
        className="form-description"
      >
        W razie jakichkolwiek pytań lub wątpliwości ~ jestem do dyspozycji i służę pomocą ;)
      </motion.span>
      <ContactForm />
    </section>
  );
};

export default Contact;
