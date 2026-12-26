import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { ModulePlaceholderPage } from './pages/ModulePlaceholderPage';
import { OverviewDashboardPage } from './pages/OverviewDashboardPage';
import { ProductsVariantsPage } from './pages/ProductsVariantsPage';

export function App() {
  return (
    <BrowserRouter basename="/console">
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <OverviewDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/products"
          element={
            <ProtectedRoute>
              <ProductsVariantsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/orders"
          element={
            <ProtectedRoute>
              <ModulePlaceholderPage
                title="Orders & Payments"
                subtitle="Order fulfillment, manual/UPI verification, and India Post tracking"
              />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reviews"
          element={
            <ProtectedRoute>
              <ModulePlaceholderPage
                title="Reviews & Enquiries"
                subtitle="Product review moderation and customer bulk enquiries"
              />
            </ProtectedRoute>
          }
        />
        <Route
          path="/customers"
          element={
            <ProtectedRoute>
              <ModulePlaceholderPage
                title="Customers"
                subtitle="Registered users, saved addresses, and order history"
              />
            </ProtectedRoute>
          }
        />
        <Route
          path="/banners"
          element={
            <ProtectedRoute>
              <ModulePlaceholderPage
                title="Banners"
                subtitle="Storefront hero banners and dual-viewport media"
              />
            </ProtectedRoute>
          }
        />
        <Route
          path="/seo"
          element={
            <ProtectedRoute>
              <ModulePlaceholderPage
                title="SEO & CMS"
                subtitle="Meta tags, OpenGraph images, and JSON-LD routes"
              />
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <ProtectedRoute>
              <ModulePlaceholderPage
                title="Site Settings"
                subtitle="Maintenance mode, legal policies, social links, and login media"
              />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
