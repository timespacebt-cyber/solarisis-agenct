import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { Dashboard } from "./pages/Dashboard";
import { AuditPage } from "./pages/AuditPage";

export default function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/audit/:userId/:leadId" element={<AuditPage />} />
      </Routes>
    </Router>
  );
}
