import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/index.css";

// The records ship inside the app chunk; load it after the shell has painted
// so the page shows "Loading the records…" instead of staying blank.
const root = createRoot(document.getElementById("root")!);
import("./App").then(({ App }) =>
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
);
