import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import { Loading } from './components/ui';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Labs from './pages/Labs';
import LabDetail from './pages/LabDetail';
import Availability from './pages/Availability';
import CalendarPage from './pages/CalendarPage';
import BookingForm from './pages/BookingForm';
import Bookings from './pages/Bookings';
import DefectReport from './pages/DefectReport';
import DefectManagement from './pages/DefectManagement';
import Warnings from './pages/Warnings';
import Users from './pages/Users';
import LabManagement from './pages/LabManagement';
import Reports from './pages/Reports';
import Profile from './pages/Profile';
import Settings from './pages/Settings';
import Timetable from './pages/Timetable';

/** Requires a signed-in user, optionally restricted to certain roles (the server enforces the same rules). */
function Protected({ roles }) {
  const { user, booting } = useAuth();
  const location = useLocation();
  if (booting) return <Loading className="min-h-screen" label="Starting up..." />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}

function GuestOnly() {
  const { user, booting } = useAuth();
  if (booting) return <Loading className="min-h-screen" label="Starting up..." />;
  return user ? <Navigate to="/dashboard" replace /> : <Outlet />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<GuestOnly />}>
        <Route path="/login" element={<Login />} />
      </Route>

      <Route element={<Protected />}>
        <Route element={<Layout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/labs" element={<Labs />} />
          <Route path="/labs/:id" element={<LabDetail />} />
          <Route path="/availability" element={<Availability />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/warnings" element={<Warnings />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/settings" element={<Settings />} />

          <Route element={<Protected roles={['faculty']} />}>
            <Route path="/book" element={<BookingForm />} />
          </Route>
          <Route element={<Protected roles={['faculty', 'admin']} />}>
            <Route path="/bookings" element={<Bookings />} />
          </Route>
          <Route element={<Protected roles={['lab_staff']} />}>
            <Route path="/defects/report" element={<DefectReport />} />
            <Route path="/timetable" element={<Timetable />} />
          </Route>
          <Route element={<Protected roles={['lab_staff', 'admin']} />}>
            <Route path="/defects" element={<DefectManagement />} />
          </Route>
          <Route element={<Protected roles={['admin']} />}>
            <Route path="/users" element={<Users />} />
            <Route path="/manage/labs" element={<LabManagement />} />
            <Route path="/reports" element={<Reports />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
