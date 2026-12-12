// Same SVG paths and attributes as dist/icons.js icon(), rendered as JSX.
const PATHS = {
  info: "M12 11v6M12 7h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
  projects: "M3 7h7l2-3h8a1 1 0 0 1 1 1v15H3Z",
  work: "M8 6V3h8v3M3 7h18v14H3ZM3 12h18M10 12v3h4v-3",
  check: "m5 12 4 4L19 6",
  close: "m6 6 12 12M6 18 18 6",
  star: "m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z",
};

export function Icon({ name }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name] || PATHS.projects} />
    </svg>
  );
}

/** Icon plus the spoken status, as featureStatus() in legacy plan-features.js. */
export function FeatureStatus({ included, announce = true }) {
  return (
    <>
      <Icon name={included ? "check" : "close"} />
      {announce && <span className="sr-only">{included ? "Included" : "Not included"}: </span>}
    </>
  );
}
