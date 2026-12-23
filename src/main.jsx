import React from "react";
import ReactDOM from "react-dom/client";
import TrainingConstructor from "./TrainingConstructor.jsx";
import { appUpdate } from "./appUpdate.js";

appUpdate.start({ worker: navigator.serviceWorker, page: document });

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <TrainingConstructor />
  </React.StrictMode>
);
