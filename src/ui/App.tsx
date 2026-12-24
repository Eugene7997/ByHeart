import "./App.css";
import ScriptLoader from "./scripts/ScriptLoader";
import MicStatus from "./voice/MicStatus";

function App() {
  return (
    <main className="main-window">
      <ScriptLoader />
      <MicStatus />
    </main>
  );
}

export default App;
