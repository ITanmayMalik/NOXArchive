// The NOX file icons: a solid page with a turned corner. Blue with writing lines is a document, green with a grid is a sheet.
const PAGE = "M6 1.5h8.25L20.5 7.75V20a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 20V4A2.5 2.5 0 0 1 6 1.5Z";
const FOLD = "M14.25 1.5 20.5 7.75H16a1.75 1.75 0 0 1-1.75-1.75Z";

/** `kind` is "sheet" for a spreadsheet; anything else is a document. */
export default function FileIcon({ kind, className }) {
  const sheet = kind === "sheet";
  return (
    <svg className={`nox-file-icon ${sheet ? "is-sheet" : "is-doc"}${className ? ` ${className}` : ""}`} viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
      <path className="page" d={PAGE} />
      <path className="fold" d={FOLD} />
      {sheet
        ? <path className="mark" fillRule="evenodd" d="M7 10.5h10a.75.75 0 0 1 .75.75v7.5a.75.75 0 0 1-.75.75H7a.75.75 0 0 1-.75-.75v-7.5A.75.75 0 0 1 7 10.5Zm.75 1.5v1.9h3.5V12Zm5 0v1.9h3.5V12Zm-5 3.4V18h3.5v-2.6Zm5 0V18h3.5v-2.6Z" />
        : <path className="mark" d="M7 11h10v1.6H7Zm0 3.2h10v1.6H7Zm0 3.2h6.5V19H7Z" />}
    </svg>
  );
}
