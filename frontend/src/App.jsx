import { useState } from 'react';
import { Routes, Route, NavLink, useLocation, useNavigate } from 'react-router-dom';
import ScanPage from '@/pages/ScanPage';
import HistoryPage from '@/pages/HistoryPage';
import { Button } from '@/components/ui/button';
import { currentTheme, applyTheme } from '@/lib/theme';
import HelpPage from '@/pages/HelpPage';
import ExportPage from '@/pages/ExportPage';
import DevPage from '@/pages/DevPage';

const link = ({ isActive }) => `text-xs uppercase tracking-wide ${isActive ? 'text-foreground' : 'text-muted-foreground'}`;

// A bare "_" that most people will ignore. Press it to open the Dev page (it then reads "Dev");
// press "Dev" to go back to where you were (it is a "_" again).
function DevToggle() {
  const { pathname, state } = useLocation();
  const navigate = useNavigate();
  const open = pathname === '/dev';
  return (
    <button
      type="button"
      aria-label={open ? 'Close Dev page' : 'Open Dev page'}
      onClick={() => (open ? navigate(state?.from ?? '/') : navigate('/dev', { state: { from: pathname } }))}
      className="absolute right-0 top-full h-4 text-xs leading-none text-muted-foreground/50 hover:text-muted-foreground px-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {open ? 'Dev' : '_'}
    </button>
  );
}

function ThemeToggle({ theme, set }) {
  const next = theme === 'light' ? 'dark' : 'light';
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-label="Origin Comics theme"
        title="Origin Comics theme"
        aria-pressed={theme === 'origin'}
        onClick={() => set(theme === 'origin' ? 'dark' : 'origin')}
        className="size-8 shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring transition-transform active:scale-90"
      >
        <img src="/logo-icon.png" alt="" className="size-full" />
      </button>
      <Button variant="outline" size="sm" onClick={() => set(next)}>
        {next === 'dark' ? 'Dark mode' : 'Light mode'}
      </Button>
    </div>
  );
}

function Title({ theme }) {
  if (theme === 'origin') {
    return (
      <h1 className="flex items-center gap-3 font-origin font-black uppercase leading-[0.88] text-[2.6rem]">
        <img src="/mascot.png" alt="" className="h-20 w-auto shrink-0" />
        <span>
          <span className="block text-white">Origin</span>
          <span className="block text-[#800000]">Comics</span>
        </span>
      </h1>
    );
  }
  return <h1 className="text-3xl font-serif text-foreground">Ero-jiji エロ爺 Comics-SCAN</h1>;
}

export default function App() {
  const [theme, setTheme] = useState(currentTheme);
  const set = (t) => { applyTheme(t); setTheme(t); };
  return (
    <div className="max-w-3xl mx-auto px-6 py-10">
      <header className="mb-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <Title theme={theme} />
          <div className="relative">
            <ThemeToggle theme={theme} set={set} />
            <DevToggle />
          </div>
        </div>
        <nav className="flex gap-5 mt-5 pt-3 border-t">
          <NavLink to="/" end className={link}>Scan</NavLink>
          <NavLink to="/history" className={link}>History</NavLink>
          <NavLink to="/export" className={link}>Export</NavLink>
          <NavLink to="/help" className={link}>Help</NavLink>
        </nav>
      </header>
      <Routes>
        <Route path="/" element={<ScanPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/export" element={<ExportPage />} />
        <Route path="/help" element={<HelpPage />} />
        <Route path="/dev" element={<DevPage />} />
      </Routes>
      <footer className="mt-12 pt-6 border-t text-xs text-muted-foreground">
        Every row records how it was entered: barcode photo, barcode scan, barcode typed or manually inputted.
      </footer>
    </div>
  );
}
