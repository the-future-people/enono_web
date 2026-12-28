import "@fontsource-variable/baloo-2";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/noto-sans";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { load } from "./store";
import "./styles.css";

void load();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
