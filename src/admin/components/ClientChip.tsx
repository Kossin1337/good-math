import type { Client } from "../data/types";
import { initials } from "../data/ledgerMath";

interface Props {
  client: Client | undefined;
  onClick?: () => void;
}

/** Short client code with initials; the full name appears on hover / focus. */
const ClientChip: React.FC<Props> = ({ client, onClick }) => {
  if (!client) return <span className="client-chip client-chip--missing">brak</span>;
  const Tag = onClick ? "button" : "span";
  return (
    <Tag className="client-chip" onClick={onClick} type={onClick ? "button" : undefined} aria-label={client.fullName}>
      <span className="client-chip__initials">{initials(client.fullName)}</span>
      <span className="client-chip__code">{client.code}</span>
      <span className="client-chip__tip" role="tooltip">
        {client.fullName}
      </span>
    </Tag>
  );
};

export default ClientChip;
