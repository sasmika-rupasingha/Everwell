import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Order matters: theme tokens, then the shared kit, then Everwell's own styles.
import "./styles/tokens.css";
import "./ui/styles/kit.css";
import "./styles/everwell.css";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
