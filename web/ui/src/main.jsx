import { createRoot } from "react-dom/client";
import "./styles/app.css";
import App from "./App.jsx";
import { startInputGuard } from "./core/input-guard.js";
startInputGuard();
createRoot(document.getElementById("root")).render(<App />);
