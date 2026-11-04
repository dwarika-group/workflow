import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { hasModuleAccess, resolveModuleMode } from './AuthProvider.model';
import type { ModuleMode } from './AuthProvider.model';
import { useAuthViewModel } from './AuthProvider.viewmodel';
import { LoginDialog } from 'components/Dialog/LoginDialog';
import { RestrictDialog } from 'components/Dialog/RestrictDialog';
import type { AuthContextValue, Permission } from './AuthProvider.types';

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuthContext() {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuthContext must be used within AuthProvider');
    return ctx;
}

export function useOptionalAuthContext(): AuthContextValue | null {
    return useContext(AuthContext);
}

export function useMyPermissions(): Permission[] | undefined {
    return useAuthContext().permissions;
}

export function useHasWriteAccess(module: Permission['module']): boolean {
    return hasModuleAccess(useMyPermissions(), module, 'WRITE');
}

export function useModulePermission(module: Permission['module']): { canRead: boolean; canWrite: boolean } {
    const permissions = useMyPermissions();
    return {
        canRead: hasModuleAccess(permissions, module),
        canWrite: hasModuleAccess(permissions, module, 'WRITE'),
    };
}

export function useModuleMode(module: Permission['module']): ModuleMode {
    const { permissions, pendingPermissions } = useAuthContext();
    return resolveModuleMode(permissions, pendingPermissions, module);
}

export function AuthProvider({ children }: { children: ReactNode }) {
    const { contextValue, loginDialog, restrictDialog } = useAuthViewModel();

    return (
        <AuthContext.Provider value={contextValue}>
            {children}
            <LoginDialog
                isOpen={loginDialog.isOpen}
                mode={loginDialog.mode}
                phone={loginDialog.phone}
                otpExpiresAt={loginDialog.otpExpiresAt}
                textData={loginDialog.textData}
                errorKey={loginDialog.errorKey}
                onLogin={loginDialog.onLogin}
                onVerify={loginDialog.onVerify}
                onBack={loginDialog.onBack}
                onExpire={loginDialog.onExpire}
            />
            <RestrictDialog
                isOpen={restrictDialog.isOpen}
                message={restrictDialog.message}
                releasedAt={restrictDialog.releasedAt}
                onExhaust={restrictDialog.onExhaust}
            />
        </AuthContext.Provider>
    );
}
