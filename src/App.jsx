import React, { useState, useRef, useEffect } from 'react';
import { HashRouter, useLocation } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { DataProvider, useData } from './context/DataContext';
import Navigation from './components/Navigation';
import UpdateBanner from './components/UpdateBanner';
import SplashScreen from './components/SplashScreen';
import LoginGate from './components/LoginGate';
import Dashboard from './pages/Dashboard';
import Sites from './pages/Sites';
import Todos from './pages/Todos';
import CalendarPage from './pages/CalendarPage';
import Collections from './pages/Collections';

const TABS = [
  { path: '/',            Component: Dashboard },
  { path: '/sites',       Component: Sites },
  { path: '/todos',       Component: Todos },
  { path: '/calendar',    Component: CalendarPage },
  { path: '/collections', Component: Collections },
];

function AppContent() {
  const { toast } = useData();
  const location  = useLocation();
  // 앱을 처음 열 때만 시작 로고를 보여줌
  const [splashMounted, setSplashMounted] = useState(true);

  const [activeTab, setActiveTab] = useState(() => {
    const idx = TABS.findIndex(t => t.path === location.pathname);
    return idx >= 0 ? idx : 0;
  });
  const prevPathname = useRef(location.pathname);

  useEffect(() => {
    if (location.pathname === prevPathname.current) return;
    prevPathname.current = location.pathname;
    const idx = TABS.findIndex(t => t.path === location.pathname);
    if (idx >= 0 && idx !== activeTab) {
      setActiveTab(idx);
    }
  }, [location.pathname, activeTab]);

  return (
    <>
      <div className="app-container">
        <div style={{ flex: 1, overflow: 'hidden', minHeight: 0 }}>
          {TABS.map(({ Component }, i) => (
            <div
              key={i}
              style={{
                display: i === activeTab ? 'flex' : 'none',
                flexDirection: 'column',
                height: '100%',
                overflow: 'hidden',
              }}
            >
              <Component />
            </div>
          ))}
        </div>
        <Navigation />
        <UpdateBanner />
        {splashMounted && <SplashScreen onRemove={() => setSplashMounted(false)} />}
        {toast && <div className="toast">{toast}</div>}
      </div>
    </>
  );

}

export default function App() {
  return (
    <HashRouter>
      <ThemeProvider>
        <LoginGate>
          <DataProvider>
            <AppContent />
          </DataProvider>
        </LoginGate>
      </ThemeProvider>
    </HashRouter>
  );
}
