// Inline text from the backend keeps **bold** and *italic* markers; render them as elements.
export default function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^\*\*[^*]+\*\*$/.test(p) ? <strong key={i} className="font-semibold text-foreground">{p.slice(2, -2)}</strong>
        : /^\*[^*\s][^*]*\*$/.test(p) ? <em key={i}>{p.slice(1, -1)}</em>
        : <span key={i}>{p}</span>,
      )}
    </>
  );
}
