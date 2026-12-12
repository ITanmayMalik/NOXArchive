// Full-page account screen behavior: password reveal, guest dismissal.
document.addEventListener("click", e => {
  const reveal = e.target.closest?.("[data-auth-reveal]");
  if (reveal) { const input = reveal.parentElement.querySelector("input"), show = input.type === "password"; input.type = show ? "text" : "password"; reveal.textContent = show ? "Hide" : "Show"; reveal.setAttribute("aria-pressed", String(show)); reveal.setAttribute("aria-label", show ? "Hide password" : "Show password"); }
  if (e.target.closest?.("[data-auth-close]")) document.querySelector("#modal")?.close();
});
