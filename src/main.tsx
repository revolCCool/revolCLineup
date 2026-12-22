import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { DialogPolyfillInit } from "@/components/DialogPolyfillInit";
import { App } from "./App";

const rootEl = document.getElementById("root");
if (!rootEl) {
  throw new Error("Root element #root not found.");
}

createRoot(rootEl).render(
  <StrictMode>
    <DialogPolyfillInit />
    <App />
  </StrictMode>
);
