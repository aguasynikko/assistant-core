/** A phone number as a tap-to-call link that never breaks across lines. Colour is inherited unless given. */
export default function Hotline({ number, className = "" }: { number: string; className?: string }) {
  return (
    <a href={`tel:${number.replace(/[^\d+]/g, "")}`} className={`num whitespace-nowrap font-semibold underline underline-offset-2 ${className}`}>
      {number}
    </a>
  );
}
