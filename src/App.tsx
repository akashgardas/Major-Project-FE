
import { lazy, Suspense, useSyncExternalStore } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Landing } from './pages/Landing';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { Dashboard } from './pages/Dashboard';
import { Quiz } from './pages/Quiz';
import { AppLayout } from './components/layout/AppLayout';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthContext } from './contexts/authContext';
import { Profile } from './pages/Profile';
import { Settings } from './pages/Settings';
import { api } from './services/api';
import Tutor from "./pages/Tutor";

const DailyQuizzes = lazy(() => import('./pages/DailyQuizzes'));
const LearningPlanner = lazy(() => import('./pages/LearningPlanner').then(module => ({ default: module.LearningPlanner })));

function App() {
  const session = useSyncExternalStore(api.subscribe, api.getSession);
  return (
    <ThemeProvider>
      <AuthContext.Provider value={session}>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/learning" element={<Suspense fallback={<p role="status" className="p-6 text-text-secondary">Loading Learning Planner…</p>}><LearningPlanner /></Suspense>} />
              <Route path="tutor" element={<Tutor />} />
              <Route path="/quiz" element={<Quiz />} />
              <Route path="/daily-quizzes" element={
                <Suspense fallback={<p role="status" className="p-6 text-text-secondary">Loading Daily Quizzes…</p>}>
                  <DailyQuizzes />
                </Suspense>
              } />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthContext.Provider>
    </ThemeProvider>
  );
}

export default App;
