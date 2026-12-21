import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import Sidebar from './components/Sidebar';
import ClientLayout from './components/ClientLayout';
import { AuthProvider } from './contexts/AuthContext';
import './index.css';

// Auth pages
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';

// Client pages
import ClientDashboard from './pages/client/DashboardPage';
import DietaryLogPage from './pages/client/DietaryLogPage';
import HealthProfilePage from './pages/client/HealthProfilePage';
import MealPlannerPage from './pages/client/MealPlannerPage';
import RecommendationsPage from './pages/client/RecommendationsPage';
import NutritionalInfoPage from './pages/client/NutritionalInfoPage';

// Nutritionist pages
import FoodManagementPage from './pages/nutritionist/FoodManagementPage';
import NutritionistDashboard from './pages/nutritionist/NutritionistDashboard';
import ClientProfilePage from './pages/nutritionist/ClientProfilePage';

// Admin pages
import AdminDashboard from './pages/admin/AdminDashboard';
import ReportAnalysisPage from './pages/admin/ReportAnalysisPage';

/**
 * App shell with sidebar + main content area.
 * Only rendered for authenticated users.
 */
function AppShell({ children }) {
  return (
    <div className="app-shell">
      <Sidebar />
      <main className="main-content">
        {children}
      </main>
    </div>
  );
}

function AppRoutes() {
  return (
    <Routes>
      {/* Public auth routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      {/* Client & Main routes */}
      <Route path="/" element={<ClientDashboard />} />
      <Route path="/dashboard" element={<ClientDashboard />} />
      <Route path="/home" element={<Navigate to="/" replace />} />
      <Route path="/explore" element={<Navigate to="/#bb-about" replace />} />
      <Route path="/health-profile" element={
        <ClientLayout><HealthProfilePage /></ClientLayout>
      } />
      <Route path="/recommendations" element={
        <ClientLayout><RecommendationsPage /></ClientLayout>
      } />
      <Route path="/meal-plan" element={
        <ClientLayout><MealPlannerPage /></ClientLayout>
      } />
      <Route path="/dietary-log" element={
        <ClientLayout><DietaryLogPage /></ClientLayout>
      } />
      <Route path="/food-database" element={
        <ClientLayout><NutritionalInfoPage /></ClientLayout>
      } />
      <Route path="/nutrition-info" element={<Navigate to="/food-database" replace />} />
      <Route path="/food-log" element={<Navigate to="/dietary-log" replace />} />

      {/* Nutritionist routes */}
      <Route path="/nutritionist" element={
        <ProtectedRoute allowedRoles={['nutritionist', 'admin']}>
          <AppShell><NutritionistDashboard /></AppShell>
        </ProtectedRoute>
      } />
      <Route path="/clients" element={<Navigate to="/nutritionist" replace />} />
      <Route path="/clients/:clientId" element={
        <ProtectedRoute allowedRoles={['nutritionist', 'admin']}>
          <AppShell><ClientProfilePage /></AppShell>
        </ProtectedRoute>
      } />
      <Route path="/foods" element={
        <ProtectedRoute allowedRoles={['nutritionist', 'admin']}>
          <AppShell><FoodManagementPage /></AppShell>
        </ProtectedRoute>
      } />
      <Route path="/verify-foods" element={<Navigate to="/nutritionist?tab=pending" replace />} />

      {/* Admin routes */}
      <Route path="/admin" element={
        <ProtectedRoute allowedRoles={['admin']}>
          <AppShell><AdminDashboard /></AppShell>
        </ProtectedRoute>
      } />
      <Route path="/admin/reports" element={
        <ProtectedRoute allowedRoles={['admin']}>
          <AppShell><ReportAnalysisPage /></AppShell>
        </ProtectedRoute>
      } />
      <Route path="/admin/users" element={<Navigate to="/admin" replace />} />
      <Route path="/admin/clients" element={<Navigate to="/admin" replace />} />

      {/* Catch-all */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}
