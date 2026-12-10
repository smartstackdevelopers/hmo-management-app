import DashboardScreen from '@/components/dashboard/DashboardScreen';
import { LandlordHome } from '@/components/dashboard/LandlordHome';
import { SuperAdminHome } from '@/components/dashboard/SuperAdminHome';
import { StaffHome } from '@/components/staff/StaffHome';
import { StaffMobileLater } from '@/components/tenant/StaffMobileLater';
import { TenantHome } from '@/components/tenant/TenantHome';
import { staffShellActive } from '@/constants/navigation';
import { useAuth } from '@/contexts/AuthContext';

export default function HomeTab() {
  const { hmore, user } = useAuth();
  if (hmore && user?.role === 'tenant') return <TenantHome />;
  if (user?.role === 'landlord') return <LandlordHome />;
  if (staffShellActive(user?.role, !!hmore)) return <StaffHome />;
  if (hmore && user?.role === 'admin') return <SuperAdminHome />;
  if (hmore) return <StaffMobileLater />;
  return <DashboardScreen />;
}
