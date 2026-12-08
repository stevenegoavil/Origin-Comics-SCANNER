import { Routes, Route, NavLink } from 'react-router-dom';
import ScanPage from '@/pages/ScanPage';
import HistoryPage from '@/pages/HistoryPage';
import ExportPage from '@/pages/ExportPage';

const link = ({ isActive }) => `text-xs uppercase tracking-wide ${isActive ? 'text-foreground' : 'text-muted-foreground'}`;

export default function App() {
  return (
    <div className="max-w-3xl mx-auto px-6 py-10">
      <header className="mb-8">
        <h1 className="text-3xl font-serif text-foreground">Ero-jiji エロ爺 Comics-SCAN</h1>
        <p className="text-xs uppercase tracking-wide text-muted-foreground -mt-1">
          Scan · identify · log
        </p>
        <nav className="flex gap-5 mt-5 pt-3 border-t">
          <NavLink to="/" end className={link}>Scan</NavLink>
          <NavLink to="/history" className={link}>History</NavLink>
          <NavLink to="/export" className={link}>Export</NavLink>
        </nav>
      </header>
      <Routes>
        <Route path="/" element={<ScanPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/export" element={<ExportPage />} />
      </Routes>
      <footer className="mt-12 pt-6 border-t text-xs text-muted-foreground">
        Every row records how it was scanned: barcode, OCR or manual.
      </footer>
    </div>
  );
}
