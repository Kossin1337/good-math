import { formatMoney } from "../data/format";

const Money: React.FC<{ value: number; signed?: boolean; className?: string }> = ({ value, signed, className }) => {
  const tone = value < 0 ? "neg" : value > 0 ? "pos" : "zero";
  return (
    <span className={`money money--${signed ? tone : "plain"} ${className ?? ""}`}>
      {signed && value > 0 ? "+" : ""}
      {formatMoney(value)}
    </span>
  );
};

export default Money;
