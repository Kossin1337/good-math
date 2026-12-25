import type { Client } from "../data/types";
import { telHref } from "../data/format";

/** Everything needed to contact a client, used inside expanded rows and cards. */
const ClientDetails: React.FC<{ client: Client | undefined; extraNote?: string }> = ({ client, extraNote }) => {
  if (!client) return <p className="admin-muted">Brak powiązanego klienta.</p>;
  return (
    <dl className="client-details">
      <div>
        <dt>Imię i nazwisko</dt>
        <dd>{client.fullName}</dd>
      </div>
      <div>
        <dt>Telefon</dt>
        <dd>{client.phone ? <a href={telHref(client.phone)}>{client.phone}</a> : "—"}</dd>
      </div>
      <div>
        <dt>E-mail</dt>
        <dd>{client.email ? <a href={`mailto:${client.email}`}>{client.email}</a> : "—"}</dd>
      </div>
      <div>
        <dt>Adres / forma</dt>
        <dd>{client.address || "—"}</dd>
      </div>
      <div>
        <dt>Szkoła</dt>
        <dd>
          {client.school || "—"}
          {client.classSemester ? `, ${client.classSemester}` : ""}
        </dd>
      </div>
      {client.notes && (
        <div className="client-details__wide">
          <dt>Notatki</dt>
          <dd>{client.notes}</dd>
        </div>
      )}
      {extraNote && (
        <div className="client-details__wide">
          <dt>Info do wpisu</dt>
          <dd>{extraNote}</dd>
        </div>
      )}
    </dl>
  );
};

export default ClientDetails;
