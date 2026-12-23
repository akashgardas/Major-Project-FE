import { LoadingState } from './components/ui/LoadingState';

import { lazy, Suspense, useSyncExternalStore } from 'react';
import { BrowserRouter, Routes, Route, useSearchParams } from 'react-router-dom';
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
const MyLearning = lazy(() => import('./pages/MyLearning'));
const NewCourse = lazy(() => import('./pages/NewCourse'));
const CourseRoadmap = lazy(() => import('./pages/CourseRoadmap'));
const TopicLearning = lazy(() => import('./pages/TopicLearning'));

function LearningEntry() {
  const [search] = useSearchParams();
  return search.has('workflow') ? <LearningPlanner /> : <MyLearning />;
}

function App() {
  const session = useSyncExternalStore(api.subscribe, api.getSession);
  return (
    <ThemeProvider>
      <AuthContext.Provider value={session}>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<div className="original-auth-layout contents"><Login /></div>} />
            <Route path="/register" element={<div className="original-auth-layout contents"><Register /></div>} />

            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/learning" element={<Suspense fallback={<LearningLoading />}><LearningEntry /></Suspense>} />
              <Route path="/learning/new" element={<Suspense fallback={<LearningLoading />}><NewCourse /></Suspense>} />
              <Route path="/learning/planner" element={<Suspense fallback={<LearningLoading />}><LearningPlanner /></Suspense>} />
              <Route path="/learning/courses/:courseId" element={<Suspense fallback={<LearningLoading />}><CourseRoadmap /></Suspense>} />
              <Route path="/learning/courses/:courseId/topics/:topicId" element={<Suspense fallback={<LearningLoading />}><TopicLearning /></Suspense>} />
              <Route path="tutor" element={<Tutor />} />
              <Route path="/quiz" element={<Quiz />} />
              <Route path="/daily-quizzes" element={
                <Suspense fallback={<LoadingState variant="panel">Preparing daily practice</LoadingState>}>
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

function LearningLoading() {
  return <LoadingState variant="panel">Opening your learning workspace</LoadingState>;
}

export default App;
