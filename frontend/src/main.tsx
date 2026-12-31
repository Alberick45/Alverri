import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
// fonts ship with the app, so it looks the same with no internet
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/space-grotesk/latin-500.css";
import "@fontsource/space-grotesk/latin-600.css";
import "@fontsource/space-grotesk/latin-700.css";
import "./styles/tokens.css";
import "./styles/app.css";
import "./styles/features.css";
import "./styles/modern.css";
import "./styles/night.css";
import "./styles/pages.css";
import "./styles/code.css";
import "./styles/research.css";
import { App } from "./App";
import { ProfileGate } from "./components/ProfileGate";

// set the theme before the first paint, so there is no white flash
document.documentElement.dataset.theme = localStorage.getItem("alverri.theme") === "light" ? "light" : "dark";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ProfileGate>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ProfileGate>
  </StrictMode>
);
