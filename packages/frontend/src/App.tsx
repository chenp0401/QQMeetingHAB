import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from 'antd';
import AuthPage from './pages/AuthPage';
import DashboardPage from './pages/DashboardPage';
import UploadPage from './pages/UploadPage';
import MappingPage from './pages/MappingPage';
import ProgressPage from './pages/ProgressPage';
import SyncPage from './pages/SyncPage';
import Header from './components/Header';

const { Content } = Layout;

const App: React.FC = () => {
  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header />
      <Content style={{ padding: '24px' }}>
        <div className="container">
          <Routes>
            <Route path="/" element={<Navigate to="/auth" replace />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/upload" element={<UploadPage />} />
            <Route path="/mapping" element={<MappingPage />} />
            <Route path="/progress" element={<ProgressPage />} />
            <Route path="/sync" element={<SyncPage />} />
          </Routes>
        </div>
      </Content>
    </Layout>
  );
};

export default App;
