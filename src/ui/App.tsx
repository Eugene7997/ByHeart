import { useState } from "react";
import "./App.css";
import ScriptLoader from "./scripts/ScriptLoader";
import MicStatus from "./voice/MicStatus";

function App() {
  const [micInUse, setMicInUse] = useState(false);

  return (
    <main className="main-window">
      <ScriptLoader onMicInUseChange={setMicInUse} />
      <MicStatus micInUse={micInUse} />
    </main>
  );
}

export default App;
