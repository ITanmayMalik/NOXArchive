// The NOX file icons: one page shape with a turned corner; writing lines for a document, a filled header grid for a sheet.
const PAGE = "M6.5 2.75h7.6l5.15 5.15v10.85a2.5 2.5 0 0 1-2.5 2.5H6.5a2.5 2.5 0 0 1-2.5-2.5V5.25a2.5 2.5 0 0 1 2.5-2.5Z";
const FOLD = "M13.9 3v3.6a1.5 1.5 0 0 0 1.5 1.5H19";

/** `kind` is "sheet" for a spreadsheet; anything else is a document. Colours follow the theme. */
export default function FileIcon({ kind, className }) {
  return (
    <svg className={`nox-file-icon${className ? ` ${className}` : ""}`} viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PAGE} fill="currentColor" fillOpacity=".14" />
      <path d={FOLD} />
      {kind === "sheet"
        ? <><path d="M7.5 11.5h8.75v2.6H7.5Z" fill="currentColor" stroke="none" /><path d="M7.5 11.5h8.75v6.75H7.5ZM7.5 14.1h8.75M7.5 16.2h8.75M11 11.5v6.75" strokeWidth="1.2" /></>
        : <path d="M7.75 11.5h8M7.75 14.5h8M7.75 17.5h4.75" />}
    </svg>
  );
}
