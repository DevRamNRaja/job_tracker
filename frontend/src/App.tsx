import { Route, Routes } from 'react-router'

import { ApplicationDetailPage } from './applications/ApplicationDetailPage'
import { ApplicationsPage } from './applications/ApplicationsPage'
import { EditApplicationPage } from './applications/EditApplicationPage'
import { NewApplicationPage } from './applications/NewApplicationPage'
import { ProtectedRoute } from './auth/ProtectedRoute'
import { AppLayout } from './components/AppLayout'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { RegisterPage } from './pages/RegisterPage'

function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<ApplicationsPage />} />
          <Route path="/applications/new" element={<NewApplicationPage />} />
          <Route path="/applications/:jobId" element={<ApplicationDetailPage />} />
          <Route path="/applications/:jobId/edit" element={<EditApplicationPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

export default App
