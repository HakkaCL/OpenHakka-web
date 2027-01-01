import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./rareFonts.css";
import "./index.css";
import { App } from "./App";
import { installNativeShell } from "./platform/native";

installNativeShell();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
