import { Link } from "react-router-dom";

/** Text where [Library](/library) becomes a link to that page. */
export function Linked({ text, onFollow }: { text: string; onFollow?: () => void }) {
  return (
    <>
      {text.split(/(\[[^\]]+\]\([^)]+\))/).map((part, i) => {
        const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        return link ? <Link key={i} className="text-link" to={link[2]} onClick={onFollow}>{link[1]}</Link> : part;
      })}
    </>
  );
}
