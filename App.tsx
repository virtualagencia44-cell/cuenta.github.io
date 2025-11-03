import React, { useState, useMemo, useEffect } from 'react';
import { User, onAuthStateChanged, signOut, sendPasswordResetEmail } from 'firebase/auth';
import { auth } from './firebase';
import Login from './components/Login';
import Header from './components/Header';
import Cart from './components/Cart';
import ClientList from './components/ClientList';
import BottomNav from './components/BottomNav';
import Notifications from './components/Notifications';
import ServiceGrid from './components/ServiceGrid';
import ServiceModal from './components/ServiceModal';
import AddServiceSelectionModal from './components/AddServiceSelectionModal';
import Toast from './components/Toast';
import ResellerPanel from './components/ResellerPanel';
import ImportClients from './components/ImportClients';
import ChangePasswordModal from './components/ChangePasswordModal';
import { STREAMING_SERVICES } from './constants';
import type { CartItem, StreamingService } from './types';

// Type for customer data used in the "Add Service" flow
interface CustomerData {
  name: string;
  phone: string;
  subscriptions: CartItem[];
}

// Type for the toast notification
interface ToastState {
  id: number;
  message: string;
  ctaText: string;
  onCtaClick: () => void;
}

const LOCAL_STORAGE_KEY = 'streaming-app-clients';

const LoadingScreen = () => (
    <div className="min-h-screen flex items-center justify-center bg-slate-900">
        <svg className="animate-spin h-10 w-10 text-cyan-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
    </div>
);


function App() {
  const [user, setUser] = useState<User | null>(null);
  const [userRole, setUserRole] = useState<'Admin' | 'Reseller' | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [clients, setClients] = useState<CartItem[]>([]);
  const [activeView, setActiveView] = useState<'services' | 'clients' | 'notifications' | 'resellers'>('services');
  const [modalConfig, setModalConfig] = useState<{ service: StreamingService; initialData?: { name: string; phone: string } } | null>(null);
  const [customerForNewService, setCustomerForNewService] = useState<CustomerData | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        if (currentUser.email === 'sebastianpavon90@gmail.com') {
          setUserRole('Admin');
        } else {
          setUserRole('Reseller');
        }
      } else {
        setUserRole(null);
      }
      setIsAuthLoading(false);
    });
    return () => unsubscribe(); // Cleanup subscription on unmount
  }, []);

  // Load clients from localStorage on initial render
  useEffect(() => {
    try {
      const storedClients = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (storedClients) {
        setClients(JSON.parse(storedClients));
      }
    } catch (error) {
      console.error("Failed to load clients from local storage", error);
    }
  }, []);

  // Save clients to localStorage whenever they change
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(clients));
    } catch (error) {
      console.error("Failed to save clients to local storage", error);
    }
  }, [clients]);


  // Filter clients based on user role
  const myClients = useMemo(() => {
    if (!user || !user.email || userRole === 'Admin') return [];
    return clients.filter(c => c.resellerId === user.email);
  }, [clients, user, userRole]);

  const adminClients = useMemo(() => {
    if (userRole !== 'Admin' || !user || !user.email) return [];
    return clients.filter(c => c.resellerId === user.email);
  }, [clients, user, userRole]);

  const resellerClients = useMemo(() => {
    if (userRole !== 'Admin' || !user || !user.email) return [];
    return clients.filter(c => c.resellerId !== user.email);
  }, [clients, user, userRole]);

  const clientsForView = useMemo(() => {
    if (userRole === 'Admin') {
      return adminClients;
    }
    return myClients;
  }, [userRole, adminClients, myClients]);
  
  const clientsForNotifications = useMemo(() => {
    if (userRole === 'Admin') return clients;
    return myClients;
  }, [clients, myClients, userRole]);
  
  const handleAddToCart = (
    serviceToAdd: StreamingService, 
    screensToAdd: number, 
    customerName: string, 
    customerPhone: string,
    options: { bypassClientExistsCheck?: boolean } = {}
  ) => {
    if (!options.bypassClientExistsCheck) {
      const relevantClients = userRole === 'Admin' ? clients : myClients;
      const existingClient = relevantClients.find(c => 
          c.customerPhone === customerPhone || 
          c.customerName.toLowerCase() === customerName.toLowerCase()
      );

       if (userRole === 'Admin' && existingClient && existingClient.resellerId !== user?.email) {
         setToast({
              id: Date.now(),
              message: `"${existingClient.customerName}" ya es cliente de otro revendedor.`,
              ctaText: 'Ver Revendedores',
              onCtaClick: () => {
                  setActiveView('resellers');
                  setToast(null);
              }
          });
          return;
      } else if (existingClient) {
          setToast({
              id: Date.now(),
              message: `El cliente "${existingClient.customerName}" ya existe.`,
              ctaText: 'Ver Cliente',
              onCtaClick: () => {
                  setActiveView('clients');
                  setToast(null);
              }
          });
          return;
      }
    }
    
    const renewalDate = new Date();
    renewalDate.setDate(renewalDate.getDate() + 30);

    const newItem: CartItem = {
      id: `${serviceToAdd.name}-${Date.now()}`, // Temporary ID for the cart
      ...serviceToAdd,
      screens: screensToAdd,
      renewalDate: renewalDate.toISOString().split('T')[0],
      customerName,
      customerPhone,
      resellerId: user!.email!, // Assign the subscription to the current user's email
    };
    setCartItems(prevItems => [...prevItems, newItem]);
  };
  
  const handleAddToCartAndCloseModal = (
    serviceToAdd: StreamingService, 
    screensToAdd: number, 
    customerName: string, 
    customerPhone: string,
    options: { bypassClientExistsCheck?: boolean } = {}
    ) => {
    handleAddToCart(serviceToAdd, screensToAdd, customerName, customerPhone, options);
    setModalConfig(null);
  };

  const handleUpdateCartItem = (itemId: string, updates: Partial<Pick<CartItem, 'renewalDate'>>) => {
    setCartItems(prevItems =>
        prevItems.map(item =>
            item.id === itemId ? { ...item, ...updates } : item
        )
    );
  };

  const handleRemoveFromCart = (itemId: string) => {
      setCartItems(prevItems => prevItems.filter(item => item.id !== itemId));
  };

  const handleAddClient = () => {
    if (cartItems.length === 0) return;
    
    const newClients = cartItems.map(item => {
        const { id, ...itemData } = item; // remove temporary cart ID
        return {
            ...itemData,
            id: crypto.randomUUID(), // Assign a new, persistent unique ID
        };
    });

    setClients(prevClients => [...prevClients, ...newClients]);
    setCartItems([]);
  };

  const handleAddClients = (newClients: CartItem[]) => {
     const newClientsWithIds = newClients.map(client => {
        const { id, ...clientData } = client; // remove temporary import ID
        return {
            ...clientData,
            id: crypto.randomUUID(), // Assign a new, persistent unique ID
        };
    });
    setClients(prevClients => [...prevClients, ...newClientsWithIds]);
  };

  const handleRemoveClient = (clientId: string) => {
    setClients(prevClients => prevClients.filter(c => c.id !== clientId));
  };
  
  const handleUpdateClient = (clientId: string, updates: Partial<Pick<CartItem, 'screens'>>) => {
    setClients(prevClients => 
        prevClients.map(client => 
            client.id === clientId ? { ...client, ...updates } : client
        )
    );
  };
  
  const handleOpenAddServiceFlow = (customerData: CustomerData) => {
    setCustomerForNewService(customerData);
  };

  const handleSelectServiceForCustomer = (service: StreamingService) => {
    if (customerForNewService) {
      setModalConfig({
        service,
        initialData: { name: customerForNewService.name, phone: customerForNewService.phone },
      });
      setCustomerForNewService(null);
    }
  };

  const handleLogout = async () => {
    try {
        await signOut(auth);
    } catch (error) {
        console.error("Error signing out: ", error);
    }
  };
  
  const handlePasswordChangeRequest = () => {
    if (user && user.email) {
      return sendPasswordResetEmail(auth, user.email);
    }
    return Promise.reject('No user is logged in.');
  };

  const cartItemCount = cartItems.length;

  const notificationCount = clientsForNotifications.filter(client => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const renewalDate = new Date(client.renewalDate + 'T00:00:00');
    const diffTime = renewalDate.getTime() - today.getTime();
    const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
    return diffDays <= 7;
  }).length;

  if (isAuthLoading) {
    return <LoadingScreen />;
  }

  if (!user) {
    return <Login />;
  }

  return (
    <div className="bg-slate-900 text-white min-h-screen font-sans pb-24">
      <Header 
        cartItemCount={cartItemCount} 
        userRole={userRole}
        onOpenPasswordModal={() => setIsPasswordModalOpen(true)}
        onLogout={handleLogout}
      />
      {toast && (
          <Toast
            key={toast.id}
            message={toast.message}
            ctaText={toast.ctaText}
            onCtaClick={toast.onCtaClick}
            onClose={() => setToast(null)}
          />
      )}
      <main className="container mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeView === 'services' && (
          <>
            <div className="text-center mb-12">
              <h2 className="text-4xl font-extrabold tracking-tight sm:text-5xl">Crea un plan para tu cliente</h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
              <div className="lg:col-span-2">
                <ServiceGrid services={STREAMING_SERVICES} onSelect={(service) => setModalConfig({ service })} />
              </div>
              
              <div className="lg:col-span-1 sticky top-24">
                <Cart 
                  items={cartItems} 
                  onUpdateItem={handleUpdateCartItem} 
                  onRemoveItem={handleRemoveFromCart}
                  onAddClient={handleAddClient}
                />
              </div>
            </div>
          </>
        )}

        {activeView === 'clients' && (
          <div className="mt-2 space-y-8">
            {userRole === 'Admin' && (
              <ImportClients onAddClients={handleAddClients} />
            )}
            <ClientList 
                clients={clientsForView}
                userRole={userRole}
                onRemoveClient={handleRemoveClient} 
                onUpdateClient={handleUpdateClient}
                onAddService={handleOpenAddServiceFlow}
            />
          </div>
        )}

        {activeView === 'resellers' && userRole === 'Admin' && (
            <div className="mt-2 space-y-8">
                <ResellerPanel
                    clients={resellerClients}
                />
            </div>
        )}

        {activeView === 'notifications' && (
           <div className="mt-2">
            <Notifications clients={clientsForNotifications} />
          </div>
        )}

      </main>
      <BottomNav activeView={activeView} onViewChange={setActiveView} notificationCount={notificationCount} userRole={userRole} />

      {modalConfig && (
        <ServiceModal 
            service={modalConfig.service}
            initialData={modalConfig.initialData}
            onAddToCart={handleAddToCartAndCloseModal}
            onClose={() => setModalConfig(null)}
        />
      )}

      {customerForNewService && (
        <AddServiceSelectionModal
          isOpen={!!customerForNewService}
          onClose={() => setCustomerForNewService(null)}
          onSelectService={handleSelectServiceForCustomer}
          allServices={STREAMING_SERVICES}
          existingSubscriptions={customerForNewService.subscriptions}
          customerName={customerForNewService.name}
        />
      )}

      {isPasswordModalOpen && user && user.email && (
        <ChangePasswordModal
          userEmail={user.email}
          onClose={() => setIsPasswordModalOpen(false)}
          onConfirm={handlePasswordChangeRequest}
        />
      )}
    </div>
  );
}

export default App;