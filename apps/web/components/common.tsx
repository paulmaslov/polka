import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { X, BookOpen, ChevronDown, Check } from "lucide-react";
import { Entry, Status, stages } from "../../../contracts/catalog";
export function Sheet({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = before;
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <motion.section
        className="sheet"
        initial={{ opacity: 0, y: reduced ? 0 : 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", bounce: 0, duration: 0.32 }}
      >
        <header className="flex items-center justify-between gap-3">
          <h2>{title}</h2>
          <button className="iconbtn" aria-label="Закрыть" onClick={close}>
            <X size={20} />
          </button>
        </header>
        {children}
      </motion.section>
    </dialog>
  );
}
export function Cover({
  book,
}: {
  book: Pick<Entry, "title" | "authors" | "cover">;
}) {
  const [broken, set] = useState(false);
  const color = ["#604744", "#2e5656", "#395673", "#955f42", "#847352"][
    book.title.length % 5
  ];
  return (
    <div className="cover" style={{ background: color }}>
      {book.cover && !broken ? (
        <img
          key={book.cover}
          alt=""
          draggable={false}
          src={book.cover}
          onError={() => set(true)}
        />
      ) : (
        <div className="placeholder">
          <span>{book.authors.join(", ")}</span>
          <b>{book.title}</b>
          <BookOpen size={24} />
        </div>
      )}
    </div>
  );
}
export function StatusMenu({
  book,
  change,
}: {
  book: Entry;
  change: (s: Status) => void;
}) {
  return (
    <label className="badge" data-status={book.status}>
      <i />
      {stages[book.status]}
      <ChevronDown size={12} />
      <select
        aria-label={"Статус книги «" + book.title + "»"}
        value={book.status}
        onChange={(e) => change(e.target.value as Status)}
      >
        {(Object.keys(stages) as Status[]).map((s) => (
          <option key={s} value={s}>
            {stages[s]}
          </option>
        ))}
      </select>
    </label>
  );
}
export function ErrorText({ text }: { text: string }) {
  return text ? (
    <p role="alert" className="error">
      {text}
    </p>
  ) : null;
}
export function Done({ children }: { children: React.ReactNode }) {
  return (
    <div className="toast" role="status">
      <Check size={17} />
      {children}
    </div>
  );
}
