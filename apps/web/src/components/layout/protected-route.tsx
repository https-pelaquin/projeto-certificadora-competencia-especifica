import { Loader2 } from 'lucide-react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/use-auth';
import type { Permission, Role } from '@/types';

interface ProtectedRouteProps {
  allowedRoles?: Role[];
  allowedPermissions?: Permission[];
  children?: React.ReactNode;
}

export function ProtectedRoute({
  allowedRoles,
  allowedPermissions,
  children,
}: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, hasAnyActiveRole, hasAnyPermission } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-[#164E3F]" />
          <span>Verificando sessão e vigência de perfil...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    // Guarda o destino (ex.: link de votação do e-mail) para voltar a ele depois do login.
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }

  if (allowedRoles && !hasAnyActiveRole(allowedRoles)) {
    return <Navigate to="/acesso-negado" replace />;
  }


  if (allowedPermissions && !hasAnyPermission(allowedPermissions)) {
    return <Navigate to="/acesso-negado" replace />;
  }

  return children ? <>{children}</> : <Outlet />;
}
