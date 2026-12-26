import { useState } from "react";
import "./App.css";
import ScriptLoader from "./scripts/ScriptLoader";
import MicStatus from "./voice/MicStatus";
import ModelPicker from "./voice/ModelPicker";

function App() {
  const [micInUse, setMicInUse] = useState(false);

  return (
    <main className="main-window">
      <ScriptLoader onMicInUseChange={setMicInUse} />
      <footer className="bottom-bar">
        <MicStatus micInUse={micInUse} />
        <ModelPicker micInUse={micInUse} />
      </footer>
    </main>
  );
}

export default App;
