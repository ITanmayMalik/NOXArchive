// Icon set identical to the legacy icon() output (same paths and attributes).
const paths = {
  plus: "M12 5v14M5 12h14",
  note: "M5 3h10l4 4v14H5ZM14 3v5h5M8 12h8M8 16h6",
  work: "M8 6V3h8v3M3 7h18v14H3ZM3 12h18M10 12v3h4v-3",
  chats: "M21 4H3v13h5l4 4v-4h9ZM7 9h10M7 13h6",
  star: "m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z",
};

export default function HomeIcon({ name }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name] ?? paths.note} />
    </svg>
  );
}
