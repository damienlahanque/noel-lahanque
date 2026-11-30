import React from 'react';
import { TreePine } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { AuthScreen } from './components/auth/AuthScreen';
import { Navbar } from './components/layout/Navbar';
import { MobileTabBar } from './components/layout/MobileTabBar';
import { FamilyDashboard } from './components/dashboard/FamilyDashboard';
import { MyWishlistView } from './components/wishlist/MyWishlistView';
import { OtherWishlistView } from './components/wishlist/OtherWishlistView';
import { ShoppingListView } from './components/shopping/ShoppingListView';
import { ProfileModal } from './components/profile/ProfileModal';
import { ToastContainer } from './components/ui/ToastContainer';

const AppShell: React.FC = () => {
  const { isLoadingAuth, currentCouple, view } = useApp();

  if (isLoadingAuth) {
    return (
      <div className="min-h-screen bg-alabaster flex flex-col items-center justify-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-pine text-alabaster flex items-center justify-center animate-pulse">
          <TreePine className="w-6 h-6" />
        </div>
        <p className="font-serif text-base text-pine">Préparation de votre espace...</p>
      </div>
    );
  }

  if (!currentCouple) {
    return (
      <>
        <AuthScreen />
        <ToastContainer />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-alabaster flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-24 md:pb-14">
        {view.type === 'dashboard' && <FamilyDashboard />}
        {view.type === 'my-wishlist' && <MyWishlistView />}
        {view.type === 'couple-wishlist' && (
          <OtherWishlistView targetCoupleId={view.coupleId} />
        )}
        {view.type === 'shopping-list' && <ShoppingListView />}
      </main>

      <MobileTabBar />
      <ProfileModal />
      <ToastContainer />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
};

export default App;
