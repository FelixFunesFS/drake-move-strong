import { createRoot } from "react-dom/client";
import { startTransition } from "react";
import App from "./App.tsx";
import "./index.css";
import { captureOwnerKey } from "./lib/ownerLink";

// Before anything renders or measures the page: keep the private checklist key on the device and out of the address bar.
captureOwnerKey();

// Use startTransition to mark the initial render as non-urgent,
// allowing the browser to remain responsive to user input
startTransition(() => {
  createRoot(document.getElementById("root")!).render(<App />);
});
